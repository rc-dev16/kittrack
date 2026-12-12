import { z } from 'zod';

const passwordSchema = z
  .string({ required_error: 'Password is required' })
  .min(8, 'Password must be at least 8 characters')
  .refine(
    (pw) => Buffer.byteLength(pw, 'utf8') <= 72,
    'Password must not exceed 72 UTF-8 bytes'
  );

export const registerBodySchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
    email: z.string().trim().toLowerCase().email('Valid email is required').max(254),
    password: passwordSchema,
  })
  .strict();

export const loginBodySchema = z
  .object({
    email: z.string().trim().toLowerCase().email('Valid email is required').max(254),
    password: z.string().min(1, 'Password is required').max(256),
  })
  .strict();
