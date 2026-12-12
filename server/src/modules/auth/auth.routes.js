import { Router } from 'express';
import { validate } from '../../middleware/validate.js';
import { loginBodySchema, registerBodySchema } from './auth.validation.js';
import { createAuthController } from './auth.controller.js';

export function createAuthRoutes({
  authService,
  authenticate,
  loginRateLimiter = (_req, _res, next) => next(),
}) {
  const router = Router();
  const controller = createAuthController(authService);

  router.post('/register', validate({ body: registerBodySchema }), controller.register);
  router.post(
    '/login',
    loginRateLimiter,
    validate({ body: loginBodySchema }),
    controller.login
  );
  router.post('/refresh', controller.refresh);
  router.post('/logout', controller.logout);
  router.post('/logout-all', authenticate, controller.logoutAll);

  return router;
}
