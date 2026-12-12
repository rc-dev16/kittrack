import mongoose from 'mongoose';
import { ConflictError, NotFoundError } from '../../utils/errors.js';
import { inventoryRepository } from './inventory.repository.js';

export function createInventoryService({ catalogCache = null } = {}) {
  async function invalidateCache() {
    if (catalogCache) {
      await catalogCache.invalidateCatalog();
    }
  }

  return {
    async listItems(query, { isAdmin = false } = {}) {
      const effectiveQuery = {
        ...query,
        includeRetired: isAdmin ? Boolean(query.includeRetired) : false,
      };

      // Step 7 Redis catalog cache integration (caches static fields + merges live availability)
      if (catalogCache && !effectiveQuery.includeRetired && effectiveQuery.inStock === undefined) {
        return catalogCache.getOrFetchCatalog(
          effectiveQuery,
          async () => inventoryRepository.listItems(effectiveQuery),
          (ids) => inventoryRepository.findLiveAvailabilityByIds(ids)
        );
      }

      return inventoryRepository.listItems(effectiveQuery);
    },

    async getItemById(id) {
      const item = await inventoryRepository.findItemById(id);
      if (!item) {
        throw new NotFoundError('Equipment item not found');
      }
      return item;
    },

    async createItem(data, actorId) {
      const session = await mongoose.startSession();
      let createdItem;
      try {
        await session.withTransaction(
          async () => {
            createdItem = await inventoryRepository.createItem(
              {
                name: data.name,
                category: data.category,
                description: data.description || '',
                totalQuantity: data.totalQuantity,
                availableQuantity: data.totalQuantity,
                lowStockThreshold: data.lowStockThreshold ?? 2,
                location: data.location,
                isActive: true,
                version: 0,
              },
              session
            );

            await inventoryRepository.createMovement(
              {
                itemId: createdItem._id,
                type: 'adjust',
                delta: data.totalQuantity,
                totalDelta: data.totalQuantity,
                loanId: null,
                actorId,
                reason: 'Initial stock creation',
              },
              session
            );
          },
          { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } }
        );
      } finally {
        await session.endSession();
      }

      await invalidateCache();
      return createdItem;
    },

    async updateItem(id, payload, actorId) {
      const { reason, totalQuantity, ...metadata } = payload;
      const session = await mongoose.startSession();
      let updatedItem;

      try {
        await session.withTransaction(
          async () => {
            const existing = await inventoryRepository.findItemById(id, session);
            if (!existing) {
              throw new NotFoundError('Equipment item not found');
            }

            let delta = 0;
            if (totalQuantity !== undefined) {
              delta = totalQuantity - existing.totalQuantity;
              if (existing.availableQuantity + delta < 0) {
                throw new ConflictError(
                  'Cannot reduce totalQuantity below currently borrowed units'
                );
              }
            }

            updatedItem = await inventoryRepository.applyMetadataAndDelta(
              id,
              {
                metadataUpdates: metadata,
                expectedTotal: existing.totalQuantity,
                newTotalQuantity: totalQuantity,
                delta,
              },
              session
            );

            if (!updatedItem) {
              throw new ConflictError(
                'Stock update conflicted with concurrent activity or would make available stock negative'
              );
            }

            if (totalQuantity !== undefined && delta !== 0) {
              await inventoryRepository.createMovement(
                {
                  itemId: updatedItem._id,
                  type: 'adjust',
                  delta,
                  totalDelta: delta,
                  loanId: null,
                  actorId,
                  reason: reason || 'Admin stock adjustment',
                },
                session
              );
            }
          },
          { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } }
        );
      } finally {
        await session.endSession();
      }

      await invalidateCache();
      return updatedItem;
    },

    async retireItem(id) {
      const retired = await inventoryRepository.retireItem(id);
      if (!retired) {
        throw new NotFoundError('Equipment item not found');
      }
      await invalidateCache();
      return retired;
    },

    async getItemMovements(id, query) {
      const item = await inventoryRepository.findItemById(id);
      if (!item) {
        throw new NotFoundError('Equipment item not found');
      }
      return inventoryRepository.listMovements(id, query);
    },

    // Cross-module service methods used by `loans` inside shared DB transactions
    async reserveStockForBorrow(itemId, quantity, session) {
      return inventoryRepository.decrementAvailableForBorrow(itemId, quantity, session);
    },

    async restoreStockForReturn(itemId, quantity, session) {
      return inventoryRepository.incrementAvailableForReturn(itemId, quantity, session);
    },

    async deductTotalForLost(itemId, quantity, session) {
      return inventoryRepository.decrementTotalForLost(itemId, quantity, session);
    },

    async appendMovement(movementData, session) {
      return inventoryRepository.createMovement(movementData, session);
    },

    async getReconciliationInputs(session) {
      const items = await inventoryRepository.getAllItems(session);
      const movementSums = await inventoryRepository.getMovementSumsByItem(session);
      return { items, movementSums };
    },

    async getLiveAvailabilityByIds(ids) {
      return inventoryRepository.findLiveAvailabilityByIds(ids);
    },
  };
}
