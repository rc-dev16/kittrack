import { getEnv } from './config/env.js';
import { logger } from './config/logger.js';
import { connectDatabase, disconnectDatabase, ensureDatabaseSetup } from './config/db.js';
import { createRedisClient, createRedisService } from './config/redis.js';
import { createRateLimiters } from './middleware/rateLimit.js';
import { createApp } from './app.js';
import { createApiRouter } from './routes.js';

async function bootstrap() {
  const env = getEnv();
  process.env.UV_THREADPOOL_SIZE = String(env.UV_THREADPOOL_SIZE);

  await connectDatabase(env.MONGODB_URI);

  const redisClient = createRedisClient(env.REDIS_URL);
  try {
    await redisClient.connect();
    logger.info('Connected to Redis');
  } catch (err) {
    logger.warn({ err: err.message }, 'Redis unreachable at startup; running in fail-open mode');
  }

  const redisService = createRedisService(redisClient);
  const { loginLimiter, generalApiLimiter } = createRateLimiters({ redisClient });

  const api = createApiRouter({
    redisService,
    loginRateLimiter: loginLimiter,
  });

  await ensureDatabaseSetup();

  const app = createApp({
    apiRouter: api.router,
    checkRedisHealth: () => redisService.checkHealth(),
    generalRateLimiter: generalApiLimiter,
  });

  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, 'KitTrack API server listening');
  });

  let shuttingDown = false;
  async function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'Graceful shutdown initiated');

    server.close(async () => {
      try {
        await disconnectDatabase();
        await redisClient.quit().catch(() => redisClient.disconnect());
        logger.info('HTTP server, MongoDB, and Redis connections closed cleanly');
        process.exit(0);
      } catch (err) {
        logger.error({ err }, 'Error during shutdown');
        process.exit(1);
      }
    });

    setTimeout(() => {
      logger.error('Forced shutdown after timeout');
      process.exit(1);
    }, 10000).unref();
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

bootstrap().catch((err) => {
  logger.fatal({ err }, 'Failed to start KitTrack API server');
  process.exit(1);
});
