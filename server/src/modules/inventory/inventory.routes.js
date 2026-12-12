import { Router } from 'express';
import { validate } from '../../middleware/validate.js';
import {
  createItemBodySchema,
  itemIdParamsSchema,
  listItemsQuerySchema,
  listMovementsQuerySchema,
  updateItemBodySchema,
} from './inventory.validation.js';
import { createInventoryController } from './inventory.controller.js';

export function createInventoryRoutes({ inventoryService, authenticate, requireRole }) {
  const router = Router();
  const controller = createInventoryController(inventoryService);

  router.get(
    '/',
    authenticate,
    validate({ query: listItemsQuerySchema }),
    controller.listItems
  );

  router.get(
    '/:id',
    authenticate,
    validate({ params: itemIdParamsSchema }),
    controller.getItem
  );

  router.post(
    '/',
    authenticate,
    requireRole('admin'),
    validate({ body: createItemBodySchema }),
    controller.createItem
  );

  router.patch(
    '/:id',
    authenticate,
    requireRole('admin'),
    validate({ params: itemIdParamsSchema, body: updateItemBodySchema }),
    controller.updateItem
  );

  router.post(
    '/:id/retire',
    authenticate,
    requireRole('admin'),
    validate({ params: itemIdParamsSchema }),
    controller.retireItem
  );

  router.get(
    '/:id/movements',
    authenticate,
    requireRole('admin'),
    validate({ params: itemIdParamsSchema, query: listMovementsQuerySchema }),
    controller.getMovements
  );

  return router;
}
