import crypto from 'node:crypto';
import Redis from 'ioredis';
import { logger } from './logger.js';

export function createRedisClient(redisUrl) {
  const client = new Redis(redisUrl, {
    connectTimeout: 500,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    lazyConnect: true,
    retryStrategy(times) {
      return Math.min(times * 250, 3000);
    },
  });

  client.on('error', (err) => {
    logger.warn({ err: err.message }, 'Redis client error (fail-open active)');
  });

  return client;
}

export function createRedisService(client, { liveAvailabilityLookup } = {}) {
  const inFlightCatalog = new Map();
  const metrics = {
    catalogHits: 0,
    catalogMisses: 0,
    analyticsHits: 0,
    analyticsMisses: 0,
  };

  function isReady() {
    return Boolean(client && client.status === 'ready');
  }

  function makeCatalogKey(query) {
    const normalized = JSON.stringify({
      page: query.page || 1,
      limit: query.limit || 20,
      category: query.category || null,
      search: query.search || null,
    });
    const hash = crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 16);
    return `kittrack:v1:catalog:q:${hash}`;
  }

  return {
    client,

    getMetrics() {
      return { ...metrics };
    },

    resetMetrics() {
      metrics.catalogHits = 0;
      metrics.catalogMisses = 0;
      metrics.analyticsHits = 0;
      metrics.analyticsMisses = 0;
    },

    async checkHealth() {
      if (!isReady()) {
        return { status: 'down' };
      }
      try {
        const pong = await client.ping();
        return { status: pong === 'PONG' ? 'up' : 'down' };
      } catch {
        return { status: 'down' };
      }
    },

    async denylistUser(userId, ttlSeconds = 600) {
      if (!isReady()) return false;
      try {
        await client.set(`kittrack:v1:denylist:user:${userId}`, '1', 'EX', ttlSeconds);
        return true;
      } catch {
        return false;
      }
    },

    async isUserDenylisted(userId) {
      if (!isReady()) return false;
      try {
        const val = await client.get(`kittrack:v1:denylist:user:${userId}`);
        return val === '1';
      } catch {
        return false;
      }
    },

    async getOrFetchCatalog(query, fetchFromDb, liveLookup = liveAvailabilityLookup) {
      const key = makeCatalogKey(query);

      if (isReady()) {
        try {
          const cachedRaw = await client.get(key);
          if (cachedRaw) {
            metrics.catalogHits += 1;
            const cached = JSON.parse(cachedRaw);
            const ids = cached.items.map((item) => item._id);

            if (ids.length > 0 && liveLookup) {
              const liveRows = await liveLookup(ids);
              const liveById = new Map(liveRows.map((row) => [String(row._id), row]));

              const merged = cached.items
                .map((staticItem) => {
                  const live = liveById.get(String(staticItem._id));
                  if (!live || !live.isActive) return null;
                  return {
                    ...staticItem,
                    availableQuantity: live.availableQuantity,
                    totalQuantity: live.totalQuantity,
                    isActive: live.isActive,
                    version: live.version,
                  };
                })
                .filter(Boolean);

              return {
                items: merged,
                pagination: cached.pagination,
              };
            }

            return cached;
          }
        } catch (err) {
          logger.warn({ err: err.message }, 'Redis catalog read failed; falling through to MongoDB');
        }
      }

      // Single-flight coalescing on cache miss
      if (inFlightCatalog.has(key)) {
        return inFlightCatalog.get(key);
      }

      metrics.catalogMisses += 1;
      const promise = (async () => {
        const freshResult = await fetchFromDb();

        if (isReady()) {
          try {
            const staticPayload = {
              items: freshResult.items.map((item) => ({
                _id: item._id,
                name: item.name,
                category: item.category,
                description: item.description,
                location: item.location,
                lowStockThreshold: item.lowStockThreshold,
                createdAt: item.createdAt,
                updatedAt: item.updatedAt,
              })),
              pagination: freshResult.pagination,
            };
            const ttlSeconds = 60 + Math.floor(Math.random() * 11);
            await client.set(key, JSON.stringify(staticPayload), 'EX', ttlSeconds);
          } catch (err) {
            logger.warn({ err: err.message }, 'Redis catalog write failed');
          }
        }

        return freshResult;
      })().finally(() => {
        inFlightCatalog.delete(key);
      });

      inFlightCatalog.set(key, promise);
      return promise;
    },

    async invalidateCatalog() {
      if (!isReady()) return;
      try {
        let cursor = '0';
        do {
          const [nextCursor, keys] = await client.scan(
            cursor,
            'MATCH',
            'kittrack:v1:catalog:*',
            'COUNT',
            100
          );
          cursor = nextCursor;
          if (keys.length > 0) {
            await client.del(...keys);
          }
        } while (cursor !== '0');
      } catch (err) {
        logger.warn({ err: err.message }, 'Redis catalog invalidation failed');
      }
    },

    async getOrSetAnalyticsSummary(computeFn) {
      const key = 'kittrack:v1:analytics:summary';
      if (isReady()) {
        try {
          const cached = await client.get(key);
          if (cached) {
            metrics.analyticsHits += 1;
            return JSON.parse(cached);
          }
        } catch {
          // fail open
        }
      }

      metrics.analyticsMisses += 1;
      const summary = await computeFn();

      if (isReady()) {
        try {
          await client.set(key, JSON.stringify(summary), 'EX', 45);
        } catch {
          // fail open
        }
      }

      return summary;
    },
  };
}
