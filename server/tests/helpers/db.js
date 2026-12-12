import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { resetEnvCache } from '../../src/config/env.js';
import { ensureDatabaseSetup } from '../../src/config/db.js';
import '../../src/modules/users/user.model.js';
import '../../src/modules/auth/session.model.js';
import '../../src/modules/inventory/item.model.js';
import '../../src/modules/inventory/stockMovement.model.js';
import '../../src/modules/loans/loan.model.js';
import '../../src/modules/loans/idempotency.model.js';

let replSet = null;

export function setupTestEnv(overrides = {}) {
  process.env.NODE_ENV = 'test';
  process.env.JWT_ACCESS_SECRET =
    overrides.JWT_ACCESS_SECRET || 'kittrack-test-secret-with-more-than-32-chars';
  process.env.JWT_ACCESS_TTL = overrides.JWT_ACCESS_TTL || '10m';
  process.env.REFRESH_TOKEN_TTL_DAYS = overrides.REFRESH_TOKEN_TTL_DAYS || '7';
  process.env.REFRESH_GRACE_SECONDS = overrides.REFRESH_GRACE_SECONDS || '20';
  process.env.ALLOWED_ORIGIN = overrides.ALLOWED_ORIGIN || 'http://localhost:5173';
  process.env.COOKIE_SECURE = 'false';
  process.env.LAB_TIMEZONE = overrides.LAB_TIMEZONE || 'UTC';
  process.env.MAX_ACTIVE_LOANS_PER_USER = overrides.MAX_ACTIVE_LOANS_PER_USER || '3';
  process.env.MAX_QTY_PER_LOAN = overrides.MAX_QTY_PER_LOAN || '5';
  process.env.MAX_LOAN_DAYS = overrides.MAX_LOAN_DAYS || '14';
  process.env.BLOCK_BORROW_IF_OVERDUE = overrides.BLOCK_BORROW_IF_OVERDUE || 'true';
  process.env.MONGODB_URI = overrides.MONGODB_URI || 'mongodb://localhost:27017/kittrack-test';
  process.env.REDIS_URL = overrides.REDIS_URL || 'redis://localhost:6379';
  resetEnvCache();
}

export async function startTestDatabase() {
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  const uri = replSet.getUri();
  setupTestEnv({ MONGODB_URI: uri });
  await mongoose.connect(uri);
  await ensureDatabaseSetup();
  return uri;
}

export async function clearTestDatabase() {
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
}

export async function stopTestDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (replSet) {
    await replSet.stop();
    replSet = null;
  }
}
