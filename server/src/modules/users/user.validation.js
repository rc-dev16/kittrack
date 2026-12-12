import { z } from 'zod';
import { objectIdSchema } from '../../middleware/validate.js';

export const userIdParamsSchema = z
  .object({
    id: objectIdSchema,
  })
  .strict();

export const listUsersQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    role: z.enum(['member', 'admin']).optional(),
    isActive: z
      .enum(['true', 'false'])
      .transform((v) => v === 'true')
      .optional(),
    search: z.string().trim().min(1).max(100).optional(),
  })
  .strict();

export const updateUserStatusBodySchema = z
  .object({
    isActive: z.boolean({
      required_error: 'isActive is required',
      invalid_type_error: 'isActive must be a boolean',
    }),
  })
  .strict();

export const updateUserRoleBodySchema = z
  .object({
    role: z.enum(['member', 'admin'], {
      required_error: 'role is required',
      invalid_type_error: 'role must be member or admin',
    }),
  })
  .strict();
