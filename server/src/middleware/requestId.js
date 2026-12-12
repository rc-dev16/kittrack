import { randomUUID } from 'node:crypto';
import { logger } from '../config/logger.js';

/**
 * Propagates incoming X-Request-Id or generates a UUID v4,
 * sets the response header, and attaches a request-scoped Pino logger.
 */
export function requestIdMiddleware(req, res, next) {
  const incoming = req.get('x-request-id');
  const requestId =
    typeof incoming === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(incoming)
      ? incoming
      : randomUUID();

  req.requestId = requestId;
  req.log = logger.child({ requestId, method: req.method, path: req.originalUrl });
  res.setHeader('X-Request-Id', requestId);
  next();
}
