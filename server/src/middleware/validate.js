import { z } from 'zod';
import { ValidationError } from '../utils/errors.js';

export const objectIdSchema = z
  .string({ required_error: 'ID is required', invalid_type_error: 'ID must be a string' })
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId format');

const MAX_NESTING_DEPTH = 20;

/**
 * Recursively inspects an object/array for MongoDB operator keys ($...),
 * dotted keys, or excessive nesting depth that could cause stack exhaustion.
 */
function inspectPayloadSafety(value, depth = 0) {
  if (depth > MAX_NESTING_DEPTH) {
    return 'Request payload nesting depth exceeds maximum allowed';
  }
  if (value === null || typeof value !== 'object') {
    return null;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const err = inspectPayloadSafety(item, depth + 1);
      if (err) return err;
    }
    return null;
  }
  for (const [key, nested] of Object.entries(value)) {
    if (key.startsWith('$') || key.includes('.')) {
      return 'Keys starting with "$" or containing "." are forbidden';
    }
    const err = inspectPayloadSafety(nested, depth + 1);
    if (err) return err;
  }
  return null;
}

/**
 * Middleware that rejects any request containing MongoDB operator keys, dotted keys,
 * or excessive nesting depth in body, query, or params.
 */
export function rejectOperatorKeys(req, _res, next) {
  for (const part of [req.body, req.query, req.params]) {
    const issue = inspectPayloadSafety(part);
    if (issue) {
      return next(
        new ValidationError('Invalid keys or structure detected in request payload', [
          { path: 'request', message: issue },
        ])
      );
    }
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
