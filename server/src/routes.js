import { Router } from 'express';
import { createUserService } from './modules/users/user.service.js';
import { createUserRoutes } from './modules/users/user.routes.js';
import { createAuthService } from './modules/auth/auth.service.js';
import { createAuthMiddleware } from './modules/auth/auth.middleware.js';
import { createAuthRoutes } from './modules/auth/auth.routes.js';
import { sessionRepository } from './modules/auth/session.repository.js';
import { createInventoryService } from './modules/inventory/inventory.service.js';
import { createInventoryRoutes } from './modules/inventory/inventory.routes.js';
import { createLoanService } from './modules/loans/loan.service.js';
import { createLoanRoutes } from './modules/loans/loan.routes.js';
import { createAnalyticsService } from './modules/analytics/analytics.service.js';
import { createAnalyticsRoutes } from './modules/analytics/analytics.routes.js';

/**
 * Composes /api/v1 module routers and dependency wiring cleanly.
 */
export function createApiRouter({
  redisService = null,
  denylistUser = null,
  isUserDenylisted = null,
  loginRateLimiter = undefined,
  catalogCache = null,
  testFaultHook = undefined,
} = {}) {
  const router = Router();

  const effectiveDenylistUser =
    denylistUser ||
    (redisService ? (userId) => redisService.denylistUser(userId) : async () => {});
  const effectiveIsDenylisted =
    isUserDenylisted ||
    (redisService ? (userId) => redisService.isUserDenylisted(userId) : async () => false);
  const effectiveCatalogCache = catalogCache || redisService;

  const userService = createUserService({
    onAccessRevoked: async (userId) => {
      await sessionRepository.revokeAllForUser(userId);
      await effectiveDenylistUser(userId);
    },
  });

  const authService = createAuthService({ userService });
  const { authenticate, requireRole } = createAuthMiddleware({
    userService,
    isUserDenylisted: effectiveIsDenylisted,
  });

  const inventoryService = createInventoryService({ catalogCache: effectiveCatalogCache });
  const loanService = createLoanService({
    inventoryService,
    userService,
    testFaultHook,
  });
  const analyticsService = createAnalyticsService({ redisService });

  router.use('/auth', createAuthRoutes({ authService, authenticate, loginRateLimiter }));
  router.use('/users', createUserRoutes({ userService, authenticate, requireRole }));
  router.use('/items', createInventoryRoutes({ inventoryService, authenticate, requireRole }));
  router.use('/loans', createLoanRoutes({ loanService, authenticate, requireRole }));
  router.use(
    '/analytics',
    createAnalyticsRoutes({ analyticsService, authenticate, requireRole })
  );

  return {
    router,
    services: { userService, authService, inventoryService, loanService, analyticsService },
    middleware: { authenticate, requireRole },
  };
}
