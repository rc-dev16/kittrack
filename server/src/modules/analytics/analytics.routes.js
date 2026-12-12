import { Router } from 'express';
import { createAnalyticsController } from './analytics.controller.js';

export function createAnalyticsRoutes({ analyticsService, authenticate, requireRole }) {
  const router = Router();
  const controller = createAnalyticsController(analyticsService);

  router.get('/summary', authenticate, requireRole('admin'), controller.getSummary);

  return router;
}
