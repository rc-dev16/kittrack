/**
 * Base typed application error mapped to RFC 9457 Problem Details JSON.
 */
export class AppError extends Error {
  constructor(message, { status = 500, type = 'about:blank', title = 'Error', errors = [], headers = {} } = {}) {
    super(message);
    this.name = this.constructor.name;
    this.status = status;
    this.type = type;
    this.title = title;
    this.errors = errors;
    this.headers = headers;
    Error.captureStackTrace(this, this.constructor);
  }
}

export class ValidationError extends AppError {
  constructor(detail = 'Request validation failed', errors = []) {
    super(detail, {
      status: 400,
      type: 'https://kittrack.local/problems/validation-error',
      title: 'Validation Error',
      errors,
    });
  }
}

export class AuthError extends AppError {
  constructor(detail = 'Authentication required') {
    super(detail, {
      status: 401,
      type: 'https://kittrack.local/problems/authentication-error',
      title: 'Unauthorized',
    });
  }
}

export class ForbiddenError extends AppError {
  constructor(detail = 'You do not have permission to perform this action') {
    super(detail, {
      status: 403,
      type: 'https://kittrack.local/problems/forbidden',
      title: 'Forbidden',
    });
  }
}

export class NotFoundError extends AppError {
  constructor(detail = 'Requested resource was not found') {
    super(detail, {
      status: 404,
      type: 'https://kittrack.local/problems/not-found',
      title: 'Not Found',
    });
  }
}

export class ConflictError extends AppError {
  constructor(detail = 'Operation conflicts with current resource state') {
    super(detail, {
      status: 409,
      type: 'https://kittrack.local/problems/conflict',
      title: 'Conflict',
    });
  }
}

export class IdempotencyMismatchError extends AppError {
  constructor(detail = 'Idempotency-Key reused with a different request payload') {
    super(detail, {
      status: 422,
      type: 'https://kittrack.local/problems/idempotency-mismatch',
      title: 'Unprocessable Entity',
    });
  }
}

export class RateLimitError extends AppError {
  constructor(detail = 'Too many requests, please try again later', retryAfterSeconds = 60) {
    super(detail, {
      status: 429,
      type: 'https://kittrack.local/problems/rate-limit-exceeded',
      title: 'Too Many Requests',
      headers: { 'Retry-After': String(retryAfterSeconds) },
    });
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(detail = 'Service temporarily unavailable, please retry', retryAfterSeconds = 1) {
    super(detail, {
      status: 503,
      type: 'https://kittrack.local/problems/service-unavailable',
      title: 'Service Unavailable',
      headers: { 'Retry-After': String(retryAfterSeconds) },
    });
  }
}
