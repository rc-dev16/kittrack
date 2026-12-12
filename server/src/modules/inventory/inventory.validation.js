import { z } from 'zod';
import { objectIdSchema } from '../../middleware/validate.js';

export const itemIdParamsSchema = z
  .object({
    id: objectIdSchema,
  })
  .strict();

export const listItemsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    category: z.string().trim().min(1).max(60).optional(),
    search: z.string().trim().min(1).max(100).optional(),
    inStock: z
      .enum(['true', 'false'])
      .transform((v) => v === 'true')
      .optional(),
    includeRetired: z
      .enum(['true', 'false'])
      .transform((v) => v === 'true')
      .optional(),
  })
  .strict();

export const createItemBodySchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
    category: z.string().trim().min(2, 'Category must be at least 2 characters').max(60),
    description: z.string().trim().max(1000).default(''),
    totalQuantity: z
      .number({ invalid_type_error: 'totalQuantity must be a number' })
      .int('totalQuantity must be an integer')
      .min(1, 'totalQuantity must be at least 1')
      .max(100000, 'totalQuantity cannot exceed 100000'),
    lowStockThreshold: z
      .number({ invalid_type_error: 'lowStockThreshold must be a number' })
      .int('lowStockThreshold must be an integer')
      .min(0, 'lowStockThreshold cannot be negative')
      .max(100000, 'lowStockThreshold cannot exceed 100000')
      .default(2),
    location: z.string().trim().min(1, 'Location is required').max(120),
  })
  .strict();

export const updateItemBodySchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    category: z.string().trim().min(2).max(60).optional(),
    description: z.string().trim().max(1000).optional(),
    totalQuantity: z
      .number({ invalid_type_error: 'totalQuantity must be a number' })
      .int('totalQuantity must be an integer')
      .min(0, 'totalQuantity cannot be negative')
      .max(100000, 'totalQuantity cannot exceed 100000')
      .optional(),
    lowStockThreshold: z
      .number({ invalid_type_error: 'lowStockThreshold must be a number' })
      .int('lowStockThreshold must be an integer')
      .min(0)
      .max(100000)
      .optional(),
    location: z.string().trim().min(1).max(120).optional(),
    reason: z.string().trim().min(1).max(300).optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.name !== undefined ||
      data.category !== undefined ||
      data.description !== undefined ||
      data.totalQuantity !== undefined ||
      data.lowStockThreshold !== undefined ||
      data.location !== undefined,
    { message: 'At least one field must be provided for update' }
  );

export const listMovementsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();
