import { Router } from 'express';
import { validate } from '../../middleware/validate.js';
import {
  listUsersQuerySchema,
  updateUserRoleBodySchema,
  updateUserStatusBodySchema,
  userIdParamsSchema,
} from './user.validation.js';
import { createUserController } from './user.controller.js';

export function createUserRoutes({ userService, authenticate, requireRole }) {
  const router = Router();
  const controller = createUserController(userService);

  router.get('/me', authenticate, controller.getMe);

  router.get(
    '/',
    authenticate,
    requireRole('admin'),
    validate({ query: listUsersQuerySchema }),
    controller.listUsers
  );

  router.patch(
    '/:id/status',
    authenticate,
    requireRole('admin'),
    validate({ params: userIdParamsSchema, body: updateUserStatusBodySchema }),
    controller.updateStatus
  );

  router.patch(
    '/:id/role',
    authenticate,
    requireRole('admin'),
    validate({ params: userIdParamsSchema, body: updateUserRoleBodySchema }),
    controller.updateRole
  );

  return router;
}
