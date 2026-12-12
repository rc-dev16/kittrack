import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import pinoHttp from 'pino-http';
import mongoose from 'mongoose';
import { getEnv } from './config/env.js';
import { logger } from './config/logger.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { rejectOperatorKeys } from './middleware/validate.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import { ForbiddenError } from './utils/errors.js';

/**
 * Builds and configures the stateless Express application.
 * Route modules and Redis health checks are injected or mounted cleanly.
 */
export function createApp({
  apiRouter = null,
  checkRedisHealth = async () => ({ status: 'disabled' }),
  generalRateLimiter = null,
} = {}) {
  const env = getEnv();
  const app = express();

  app.set('trust proxy', env.TRUST_PROXY_HOPS);
  app.disable('x-powered-by');

  app.use(requestIdMiddleware);
  app.use(
    pinoHttp({
      logger,
      genReqId: (req) => req.requestId,
      customLogLevel: (_req, res, err) => {
        if (err || res.statusCode >= 500) return 'error';
        if (res.statusCode >= 400) return 'warn';
        return 'info';
      },
      autoLogging: env.NODE_ENV !== 'test',
    })
  );

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'same-origin' },
    })
  );

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (env.ALLOWED_ORIGINS.includes(origin)) {
          return callback(null, true);
        }
        return callback(new ForbiddenError(`Origin ${origin} not allowed by CORS`));
      },
      credentials: true,
    })
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '100kb' }));
  app.use(rejectOperatorKeys);

  // Liveness probe
  app.get('/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  // Readiness probe (MongoDB authoritative + Redis advisory)
  app.get('/ready', async (_req, res) => {
    let mongoOk = false;
    try {
      if (mongoose.connection.readyState === 1 && mongoose.connection.db) {
        await mongoose.connection.db.admin().ping();
        mongoOk = true;
      }
    } catch {
      mongoOk = false;
    }

    const redis = await checkRedisHealth();
    const statusCode = mongoOk ? 200 : 503;

    res.status(statusCode).json({
      status: mongoOk ? 'ready' : 'not_ready',
      dependencies: {
        mongodb: mongoOk ? 'up' : 'down',
        redis: redis.status,
      },
      timestamp: new Date().toISOString(),
    });
  });

  if (generalRateLimiter) {
    app.use('/api/v1', generalRateLimiter);
  }

  if (apiRouter) {
    app.use('/api/v1', apiRouter);
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
