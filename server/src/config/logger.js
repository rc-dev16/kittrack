import pino from 'pino';

/**
 * Creates a structured JSON logger with automatic redaction of sensitive auth fields.
 */
export function createLogger(level = process.env.LOG_LEVEL || 'info') {
  return pino({
    level: process.env.NODE_ENV === 'test' && !process.env.LOG_LEVEL ? 'silent' : level,
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        'res.headers["set-cookie"]',
        '*.password',
        '*.passwordHash',
        '*.refreshToken',
        '*.accessToken',
      ],
      censor: '[REDACTED]',
    },
    base: {
      service: 'kittrack-api',
      pid: process.pid,
    },
    timestamp: pino.stdTimeFunctions.isoTime,
  });
}

export const logger = createLogger();
