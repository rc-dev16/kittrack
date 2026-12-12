import mongoose from 'mongoose';
import { getEnv } from './env.js';
import { logger } from './logger.js';

export const ITEMS_COLLECTION_VALIDATOR = {
  $and: [
    {
      $jsonSchema: {
        bsonType: 'object',
        required: ['name', 'category', 'totalQuantity', 'availableQuantity', 'isActive'],
        properties: {
          totalQuantity: {
            bsonType: ['int', 'long', 'double'],
            minimum: 0,
          },
          availableQuantity: {
            bsonType: ['int', 'long', 'double'],
            minimum: 0,
          },
          lowStockThreshold: {
            bsonType: ['int', 'long', 'double'],
            minimum: 0,
          },
          isActive: {
            bsonType: 'bool',
          },
        },
      },
    },
    {
      $expr: {
        $lte: ['$availableQuantity', '$totalQuantity'],
      },
    },
  ],
};

/**
 * Ensures collections, indexes, and the storage-level validator on `items` exist.
 */
export async function ensureDatabaseSetup() {
  const db = mongoose.connection.db;
  if (!db) {
    throw new Error('Database connection must be established before ensureDatabaseSetup');
  }

  // Sync indexes for all registered Mongoose models first so collections exist deterministically
  await Promise.all(
    Object.values(mongoose.models).map((model) => model.syncIndexes())
  );

  try {
    await db.createCollection('items');
  } catch (err) {
    if (err?.code !== 48 && err?.codeName !== 'NamespaceExists') {
      throw err;
    }
  }

  await db.command({
    collMod: 'items',
    validator: ITEMS_COLLECTION_VALIDATOR,
    validationLevel: 'strict',
    validationAction: 'error',
  });
}

/**
 * Connects to the MongoDB replica set with deliberate pool sizing and majority write concern.
 */
export async function connectDatabase(uri = getEnv().MONGODB_URI) {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, {
    maxPoolSize: 25,
    minPoolSize: 2,
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 15000,
    retryWrites: true,
    w: 'majority',
  });
  logger.info('Connected to MongoDB');
}

/**
 * Closes the MongoDB connection cleanly during graceful shutdown.
 */
export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    logger.info('Disconnected from MongoDB');
  }
}
