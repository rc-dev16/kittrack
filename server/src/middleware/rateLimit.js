import rateLimit, { MemoryStore } from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { RateLimitError } from '../utils/errors.js';

/**
 * Store wrapper that lazily uses RedisStore when Redis is ready and falls back
 * to MemoryStore (for login) or passes through (for general API) when Redis is down.
 */
class ResilientStore {
  constructor({ redisClient, prefix, fallbackToMemory = false }) {
    this.redisClient = redisClient;
    this.prefix = prefix;
    this.fallbackToMemory = fallbackToMemory;
    this.memoryStore = new MemoryStore();
    this.redisStore = null;
    this.windowMs = 60000;
  }

  init(options) {
    this.windowMs = options.windowMs;
    this.memoryStore.init(options);
    if (this.redisStore && typeof this.redisStore.init === 'function') {
      this.redisStore.init(options);
    }
  }

  getRedisStore() {
    if (!this.redisClient || this.redisClient.status !== 'ready') {
      return null;
    }
    if (!this.redisStore) {
      const store = new RedisStore({
        prefix: this.prefix,
        sendCommand: (...args) => this.redisClient.call(...args),
      });
      // Prevent unhandled promise rejections if Redis drops during constructor SCRIPT LOAD
      store.incrementScriptSha?.catch(() => {});
      store.getScriptSha?.catch(() => {});
      if (typeof store.init === 'function') {
        store.init({ windowMs: this.windowMs });
      }
      this.redisStore = store;
    }
    return this.redisStore;
  }

  async increment(key) {
    const store = this.getRedisStore();
    if (store) {
      try {
        return await store.increment(key);
      } catch {
        this.redisStore = null;
      }
    }
    if (this.fallbackToMemory) {
      return this.memoryStore.increment(key);
    }
    return { totalHits: 1, resetTime: new Date(Date.now() + this.windowMs) };
  }

  async decrement(key) {
    const store = this.getRedisStore();
    if (store) {
      try {
        return await store.decrement(key);
      } catch {
        // ignore
      }
    }
    if (this.fallbackToMemory) {
      return this.memoryStore.decrement(key);
    }
  }

  async resetKey(key) {
    const store = this.getRedisStore();
    if (store) {
      try {
        await store.resetKey(key);
      } catch {
        // ignore
      }
    }
    return this.memoryStore.resetKey(key);
  }
}

export function createRateLimiters({ redisClient = null, loginMax = 10, apiMax = 300 } = {}) {
  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: loginMax,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    store: new ResilientStore({
      redisClient,
      prefix: 'kittrack:v1:rl:login:',
      fallbackToMemory: true,
    }),
    keyGenerator: (req) => {
      const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      return `${rawEmail || 'anonymous'}:${req.ip}`;
    },
    handler: (_req, _res, next) => {
      next(new RateLimitError('Too many login attempts; please try again later', 900));
    },
  });

  const generalApiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: apiMax,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    store: new ResilientStore({
      redisClient,
      prefix: 'kittrack:v1:rl:api:',
      fallbackToMemory: false,
    }),
    keyGenerator: (req) => req.ip,
    handler: (_req, _res, next) => {
      next(new RateLimitError('API rate limit exceeded; please slow down', 60));
    },
  });

  return { loginLimiter, generalApiLimiter };
}
