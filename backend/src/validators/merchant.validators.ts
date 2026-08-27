import { z } from 'zod';
import { amount, uuid } from './common.validators';

/**
 * Callback URLs must be http(s). Localhost is explicitly allowed - this is a
 * local simulator and the mock merchant server runs on http://localhost:4100.
 */
const callbackUrl = z
  .string()
  .trim()
  .url('Enter a valid URL')
  .max(500)
  .refine((v) => /^https?:\/\//i.test(v), 'Callback URL must start with http:// or https://');

export const createMerchantSchema = z.object({
  merchantName: z.string().trim().min(3, 'Merchant name is too short').max(100),
  callbackUrl: callbackUrl.optional().nullable(),
});

export const updateCallbackSchema = z.object({
  callbackUrl: callbackUrl.nullable(),
});

export const settlementAccountSchema = z.object({
  accountId: uuid,
});

export const createPaymentRequestSchema = z.object({
  amount,
  description: z.string().trim().max(200).optional().nullable(),
  orderId: z
    .string()
    .trim()
    .max(64)
    .regex(/^[A-Za-z0-9._-]+$/, 'Order ID may contain letters, digits, dot, dash and underscore')
    .optional()
    .nullable(),
  expiresInSeconds: z.coerce.number().int().min(30).max(86_400).optional(),
});

export const paymentQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(['PENDING', 'PROCESSING', 'SUCCESS', 'FAILED', 'CANCELLED', 'EXPIRED']).optional(),
  search: z.string().trim().min(1).max(100).optional(),
});

export const webhookQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(['PENDING', 'SUCCESS', 'FAILED']).optional(),
});
