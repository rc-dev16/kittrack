import request from 'supertest';
import {
  clearTestDatabase,
  startTestDatabase,
  stopTestDatabase,
} from './helpers/db.js';
import { createTestUser } from './helpers/auth.js';
import { createApp } from '../src/app.js';
import { createApiRouter } from '../src/routes.js';
import { createRedisService } from '../src/config/redis.js';
import { createRateLimiters } from '../src/middleware/rateLimit.js';
import { Item } from '../src/modules/inventory/item.model.js';

function createMockRedisClient() {
  const store = new Map();
  let nowOffsetMs = 0;

  function currentNow() {
    return Date.now() + nowOffsetMs;
  }

  function purgeIfExpired(key) {
    const entry = store.get(key);
    if (!entry) return null;
    if (entry.expiresAt && currentNow() >= entry.expiresAt) {
      store.delete(key);
      return null;
    }
    return entry;
  }

  const client = {
    status: 'ready',
    advanceTimeMs(ms) {
      nowOffsetMs += ms;
    },
    clearAll() {
      store.clear();
    },
    async ping() {
      if (this.status !== 'ready') throw new Error('Redis disconnected');
      return 'PONG';
    },
    async get(key) {
      if (this.status !== 'ready') throw new Error('Redis disconnected');
      const entry = purgeIfExpired(key);
      return entry ? entry.value : null;
    },
    async set(key, value, mode, ttlSeconds) {
      if (this.status !== 'ready') throw new Error('Redis disconnected');
      const expiresAt = mode === 'EX' && ttlSeconds ? currentNow() + ttlSeconds * 1000 : null;
      store.set(key, { value, expiresAt });
      return 'OK';
    },
    async scan(_cursor, _matchFlag, pattern) {
      if (this.status !== 'ready') throw new Error('Redis disconnected');
      const prefix = pattern.replace('*', '');
      const matched = [];
      for (const key of store.keys()) {
        if (key.startsWith(prefix)) {
          purgeIfExpired(key);
          if (store.has(key)) matched.push(key);
        }
      }
      return ['0', matched];
    },
    async del(...keys) {
      if (this.status !== 'ready') throw new Error('Redis disconnected');
      let count = 0;
      for (const k of keys) {
        if (store.delete(k)) count += 1;
      }
      return count;
    },
    async call() {
      throw new Error('Not connected to real Redis script engine');
    },
  };

  return client;
}

describe('Redis Caching, Rate Limiting & Fail-Open Behaviour', () => {
  let app;
  let mockRedis;
  let redisService;

  beforeAll(async () => {
    await startTestDatabase();
    mockRedis = createMockRedisClient();
    redisService = createRedisService(mockRedis);
    const { loginLimiter } = createRateLimiters({
      redisClient: mockRedis,
      loginMax: 3,
      apiMax: 300,
    });
    const api = createApiRouter({
      redisService,
      loginRateLimiter: loginLimiter,
    });
    app = createApp({
      apiRouter: api.router,
      checkRedisHealth: () => redisService.checkHealth(),
    });
  });

  afterEach(async () => {
    mockRedis.status = 'ready';
    mockRedis.clearAll();
    redisService.resetMetrics();
    await clearTestDatabase();
  });

  afterAll(async () => {
    await stopTestDatabase();
  });

  test('catalog cache hit, miss, TTL expiry, and invalidation on item update', async () => {
    const admin = await createTestUser({ role: 'admin' });
    const member = await createTestUser({ role: 'member' });

    const created = await request(app)
      .post('/api/v1/items')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        name: 'ESP32-S3 Board',
        category: 'Microcontrollers',
        totalQuantity: 10,
        location: 'Shelf A',
      });
    const itemId = created.body.item._id;

    // 1st read -> miss
    const r1 = await request(app)
      .get('/api/v1/items')
      .set('Authorization', `Bearer ${member.accessToken}`);
    expect(r1.status).toBe(200);
    expect(redisService.getMetrics()).toMatchObject({ catalogMisses: 1, catalogHits: 0 });

    // 2nd read -> hit
    const r2 = await request(app)
      .get('/api/v1/items')
      .set('Authorization', `Bearer ${member.accessToken}`);
    expect(r2.status).toBe(200);
    expect(redisService.getMetrics()).toMatchObject({ catalogMisses: 1, catalogHits: 1 });

    // Update item -> invalidates catalog cache
    await request(app)
      .patch(`/api/v1/items/${itemId}`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ name: 'ESP32-S3 DevKit Updated' });

    const r3 = await request(app)
      .get('/api/v1/items')
      .set('Authorization', `Bearer ${member.accessToken}`);
    expect(r3.status).toBe(200);
    expect(r3.body.items[0].name).toBe('ESP32-S3 DevKit Updated');
    expect(redisService.getMetrics().catalogMisses).toBe(2);

    // Advance past 70s max TTL -> expires and misses cleanly
    mockRedis.advanceTimeMs(75_000);
    await request(app)
      .get('/api/v1/items')
      .set('Authorization', `Bearer ${member.accessToken}`);
    expect(redisService.getMetrics().catalogMisses).toBe(3);
  });

  test('live availability stays accurate after borrow without invalidating catalog cache', async () => {
    const admin = await createTestUser({ role: 'admin' });
    const member = await createTestUser({ role: 'member' });

    const created = await request(app)
      .post('/api/v1/items')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        name: 'DHT22 Sensor',
        category: 'Sensors',
        totalQuantity: 8,
        location: 'Drawer 1',
      });
    const itemId = created.body.item._id;

    // Warm cache
    const first = await request(app)
      .get('/api/v1/items')
      .set('Authorization', `Bearer ${member.accessToken}`);
    expect(first.body.items[0].availableQuantity).toBe(8);

    // Borrow 3 units (must NOT invalidate catalog cache)
    const dueDate = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
    const borrow = await request(app)
      .post('/api/v1/loans')
      .set('Authorization', `Bearer ${member.accessToken}`)
      .send({ itemId, quantity: 3, dueDate });
    expect(borrow.status).toBe(201);

    // Subsequent catalog read hits Redis static cache but merges live availability (5)
    const second = await request(app)
      .get('/api/v1/items')
      .set('Authorization', `Bearer ${member.accessToken}`);
    expect(second.status).toBe(200);
    expect(redisService.getMetrics()).toMatchObject({ catalogMisses: 1, catalogHits: 1 });
    expect(second.body.items[0].availableQuantity).toBe(5);
  });

  test('fails open cleanly when Redis is disconnected and enforces login rate limit fallback', async () => {
    const admin = await createTestUser({ role: 'admin' });
    const member = await createTestUser({
      email: 'ratelimit@kittrack.local',
      password: 'Password123!',
    });

    await request(app)
      .post('/api/v1/items')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        name: 'Failover Kit',
        category: 'Kits',
        totalQuantity: 4,
        location: 'Shelf Z',
      });

    // Disconnect Redis
    mockRedis.status = 'end';

    // /ready still returns 200 because MongoDB is up, reporting redis: 'down'
    const ready = await request(app).get('/ready');
    expect(ready.status).toBe(200);
    expect(ready.body.dependencies).toEqual({ mongodb: 'up', redis: 'down' });

    // Catalog & analytics fall through to MongoDB seamlessly
    const catalog = await request(app)
      .get('/api/v1/items')
      .set('Authorization', `Bearer ${member.accessToken}`);
    expect(catalog.status).toBe(200);
    expect(catalog.body.items).toHaveLength(1);

    const analytics = await request(app)
      .get('/api/v1/analytics/summary')
      .set('Authorization', `Bearer ${admin.accessToken}`);
    expect(analytics.status).toBe(200);
    expect(analytics.body.summary.totalItemsCount).toBe(1);

    // Login rate limiter falls back to MemoryStore and returns 429 on 4th attempt
    for (let i = 0; i < 3; i += 1) {
      await request(app).post('/api/v1/auth/login').send({
        email: 'ratelimit@kittrack.local',
        password: 'WrongPassword!',
      });
    }
    const blocked = await request(app).post('/api/v1/auth/login').send({
      email: 'ratelimit@kittrack.local',
      password: 'WrongPassword!',
    });
    expect(blocked.status).toBe(429);
    expect(blocked.headers['retry-after']).toBeDefined();
  });

  test('filters inactive items on cache hit, coalesces concurrent misses, and caches analytics summary', async () => {
    const admin = await createTestUser({ role: 'admin' });
    const member = await createTestUser({ role: 'member' });

    const i1 = await request(app)
      .post('/api/v1/items')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ name: 'Item A', category: 'Sensors', totalQuantity: 5, location: 'A1' });
    await request(app)
      .post('/api/v1/items')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ name: 'Item B', category: 'Sensors', totalQuantity: 5, location: 'B1' });

    // 1. Concurrent misses coalesce into a single DB fetch / miss count = 1
    const [c1, c2, c3] = await Promise.all([
      request(app).get('/api/v1/items').set('Authorization', `Bearer ${member.accessToken}`),
      request(app).get('/api/v1/items').set('Authorization', `Bearer ${member.accessToken}`),
      request(app).get('/api/v1/items').set('Authorization', `Bearer ${member.accessToken}`),
    ]);
    expect(c1.status).toBe(200);
    expect(c2.status).toBe(200);
    expect(c3.status).toBe(200);
    expect(redisService.getMetrics().catalogMisses).toBe(1);

    // 2. Mark Item A inactive directly without invalidating cache -> liveLookup filters it out
    await Item.updateOne({ _id: i1.body.item._id }, { $set: { isActive: false } });
    const afterInactive = await request(app)
      .get('/api/v1/items')
      .set('Authorization', `Bearer ${member.accessToken}`);
    expect(afterInactive.status).toBe(200);
    expect(afterInactive.body.items).toHaveLength(1);
    expect(afterInactive.body.items[0].name).toBe('Item B');

    // 3. Analytics summary cache miss then hit
    const a1 = await request(app)
      .get('/api/v1/analytics/summary')
      .set('Authorization', `Bearer ${admin.accessToken}`);
    const a2 = await request(app)
      .get('/api/v1/analytics/summary')
      .set('Authorization', `Bearer ${admin.accessToken}`);
    expect(a1.status).toBe(200);
    expect(a2.status).toBe(200);
    expect(redisService.getMetrics()).toMatchObject({ analyticsMisses: 1, analyticsHits: 1 });
  });
});
