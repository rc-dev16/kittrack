import { z } from 'zod';
import { ValidationError } from '../utils/errors.js';

export const objectIdSchema = z
  .string({ required_error: 'ID is required', invalid_type_error: 'ID must be a string' })
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId format');

/**
 * Recursively checks an object/array for MongoDB operator keys ($...) or dotted keys.
 */
function hasDangerousKeys(value) {
  if (value === null || typeof value !== 'object') {
    return false;
  }
  if (Array.isArray(value)) {
    return value.some(hasDangerousKeys);
  }
  for (const [key, nested] of Object.entries(value)) {
    if (key.startsWith('$') || key.includes('.')) {
      return true;
    }
    if (hasDangerousKeys(nested)) {
      return true;
    }
  }
  return false;
}

/**
 * Middleware that rejects any request containing MongoDB operator keys in body, query, or params.
 */
export function rejectOperatorKeys(req, _res, next) {
  if (hasDangerousKeys(req.body) || hasDangerousKeys(req.query) || hasDangerousKeys(req.params)) {
    return next(
      new ValidationError('Invalid keys detected in request payload', [
        { path: 'request', message: 'Keys starting with "$" or containing "." are forbidden' },
      ])
    );
  }
  return next();
}

/**
 * Validates req.body, req.query, and/or req.params against strict Zod schemas.
 * Stores validated data on req.validated = { body, query, params }.
 */
export function validate(schemas = {}) {
  return (req, _res, next) => {
    const errors = [];
    const validated = {};

    for (const part of ['params', 'query', 'body']) {
      if (!schemas[part]) continue;
      const result = schemas[part].safeParse(req[part]);
      if (!result.success) {
        for (const issue of result.error.issues) {
          errors.push({
            path: [part, ...issue.path].join('.'),
            message: issue.message,
          });
        }
      } else {
        validated[part] = result.data;
      }
    }

    if (errors.length > 0) {
      return next(new ValidationError('Request validation failed', errors));
    }

    req.validated = validated;
    return next();
  };
}
