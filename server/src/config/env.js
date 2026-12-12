import { z } from 'zod';

const booleanFromEnv = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .transform((val) => val === true || val === 'true' || val === '1');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(1),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
  UV_THREADPOOL_SIZE: z.coerce.number().int().min(4).max(128).default(16),

  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  REDIS_URL: z.string().default('redis://localhost:6379'),

  JWT_ACCESS_SECRET: z
    .string()
    .min(32, 'JWT_ACCESS_SECRET must be at least 32 characters long'),
  JWT_ACCESS_TTL: z.string().min(1).default('10m'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(7),
  REFRESH_GRACE_SECONDS: z.coerce.number().int().min(0).max(120).default(20),

  ALLOWED_ORIGIN: z.string().min(1).default('http://localhost:5173'),
  COOKIE_SECURE: booleanFromEnv.optional(),

  LAB_TIMEZONE: z.string().min(1).default('UTC'),
  MAX_ACTIVE_LOANS_PER_USER: z.coerce.number().int().min(1).max(50).default(3),
  MAX_QTY_PER_LOAN: z.coerce.number().int().min(1).max(100).default(5),
  MAX_LOAN_DAYS: z.coerce.number().int().min(1).max(365).default(14),
  BLOCK_BORROW_IF_OVERDUE: booleanFromEnv.default(true),
});

/**
 * Validates and parses environment variables using Twelve-Factor strict rules.
 * Throws an error if required secrets or configuration values are missing or invalid.
 */
export function loadEnv(source = process.env) {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }

  const data = parsed.data;

  // Validate IANA timezone string
  try {
    Intl.DateTimeFormat('en-US', { timeZone: data.LAB_TIMEZONE });
  } catch {
    throw new Error(`Invalid LAB_TIMEZONE: ${data.LAB_TIMEZONE}`);
  }

  const cookieSecure =
    data.COOKIE_SECURE !== undefined ? data.COOKIE_SECURE : data.NODE_ENV === 'production';

  const allowedOrigins = data.ALLOWED_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return Object.freeze({
    ...data,
    COOKIE_SECURE: cookieSecure,
    ALLOWED_ORIGINS: allowedOrigins,
  });
}

let cachedEnv = null;

/**
 * Returns validated configuration singleton. Allows test overrides via resetEnvCache().
 */
export function getEnv() {
  if (!cachedEnv) {
    cachedEnv = loadEnv(process.env);
  }
  return cachedEnv;
}

export function resetEnvCache() {
  cachedEnv = null;
}
