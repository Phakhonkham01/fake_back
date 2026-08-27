import { z } from 'zod';

export const uuid = z.string().uuid('Must be a valid UUID');

export const accountNumber = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^LAO-\d{9}$/, 'Account number must look like LAO-100000001');

export const amount = z.coerce
  .number({ invalid_type_error: 'Amount must be a number' })
  .positive('Amount must be greater than zero')
  .max(1_000_000_000_000, 'Amount is too large')
  .refine((v) => Number.isInteger(Math.round(v * 100)), 'Amount supports at most 2 decimals');

export const pin = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'PIN must be exactly 6 digits');

export const idempotencyKey = z.string().trim().min(8).max(128).optional();

export const description = z.string().trim().max(200).optional();

export const pagination = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().min(1).max(100).optional(),
});

export const idParam = z.object({ id: z.string().trim().min(1) });
