import { AppError, NotFoundError } from '../utils/errors.js';
import { logger } from '../config/logger.js';

/**
 * 404 handler for unmatched API routes.
 */
export function notFoundHandler(req, _res, next) {
  next(new NotFoundError(`Route ${req.method} ${req.originalUrl} not found`));
}

/**
 * Central RFC 9457 Problem Details error handler.
 */
export function errorHandler(err, req, res, _next) {
  const requestId = req.requestId || 'unknown';
  const log = req.log || logger;

  // Express JSON body-parser payload too large
  if (err?.type === 'entity.too.large' || err?.status === 413) {
    return res.status(413).json({
      type: 'https://kittrack.local/problems/payload-too-large',
      title: 'Payload Too Large',
      status: 413,
      detail: 'Request body exceeds the maximum allowed size',
      errors: [],
      requestId,
    });
  }

  // Express JSON body-parser syntax error
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      type: 'https://kittrack.local/problems/malformed-json',
      title: 'Bad Request',
      status: 400,
      detail: 'Malformed JSON request body',
      errors: [],
      requestId,
    });
  }

  // Mongoose CastError (invalid ObjectId)
  if (err?.name === 'CastError') {
    return res.status(400).json({
      type: 'https://kittrack.local/problems/validation-error',
      title: 'Validation Error',
      status: 400,
      detail: `Invalid identifier for ${err.path || 'parameter'}`,
      errors: [{ path: err.path || 'id', message: 'Invalid ObjectId format' }],
      requestId,
    });
  }

  if (err instanceof AppError) {
    if (err.headers) {
      for (const [key, value] of Object.entries(err.headers)) {
        res.setHeader(key, value);
      }
    }

    if (err.status >= 500) {
      log.error({ err }, err.message);
    } else {
      log.warn({ status: err.status, detail: err.message }, 'Handled client/business error');
    }

    return res.status(err.status).json({
      type: err.type,
      title: err.title,
      status: err.status,
      detail: err.message,
      errors: err.errors || [],
      requestId,
    });
  }

  log.error({ err }, 'Unhandled internal server error');
  return res.status(500).json({
    type: 'https://kittrack.local/problems/internal-server-error',
    title: 'Internal Server Error',
    status: 500,
    detail: 'An unexpected error occurred',
    errors: [],
    requestId,
  });
}
