import { z } from 'zod';
import { objectIdSchema } from '../../middleware/validate.js';

export const loanIdParamsSchema = z
  .object({
    id: objectIdSchema,
  })
  .strict();

export const borrowBodySchema = z
  .object({
    itemId: objectIdSchema,
    quantity: z
      .number({ invalid_type_error: 'quantity must be a number' })
      .int('quantity must be an integer')
      .min(1, 'quantity must be at least 1')
      .max(100, 'quantity exceeds maximum allowed'),
    dueDate: z.string({ required_error: 'dueDate is required' }).trim().min(1).max(64),
  })
  .strict();

export const listMyLoansQuerySchema = z
  .object({
    cursor: objectIdSchema.optional(),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    status: z.enum(['active', 'returned', 'lost']).optional(),
    overdue: z
      .enum(['true', 'false'])
      .transform((v) => v === 'true')
      .optional(),
  })
  .strict();

export const listAllLoansQuerySchema = z
  .object({
    cursor: objectIdSchema.optional(),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    status: z.enum(['active', 'returned', 'lost']).optional(),
    overdue: z
      .enum(['true', 'false'])
      .transform((v) => v === 'true')
      .optional(),
    userId: objectIdSchema.optional(),
    itemId: objectIdSchema.optional(),
  })
  .strict();
