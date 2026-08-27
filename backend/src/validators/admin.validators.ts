import { z } from 'zod';

const base = {
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().min(1).max(100).optional(),
};

export const adminUserQuerySchema = z.object({
  ...base,
  role: z.enum(['USER', 'MERCHANT', 'ADMIN']).optional(),
});

export const adminAccountQuerySchema = z.object({
  ...base,
  status: z.enum(['ACTIVE', 'FROZEN', 'CLOSED']).optional(),
});

export const adminTransactionQuerySchema = z.object({
  ...base,
  type: z.enum(['ACCOUNT_TRANSFER', 'QR_TRANSFER', 'MERCHANT_PAYMENT']).optional(),
  status: z.enum(['PENDING', 'PROCESSING', 'SUCCESS', 'FAILED', 'CANCELLED']).optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
});

export const adminMerchantQuerySchema = z.object({
  ...base,
  status: z.enum(['ACTIVE', 'SUSPENDED']).optional(),
});

export const adminPaymentQuerySchema = z.object({
  ...base,
  status: z.enum(['PENDING', 'PROCESSING', 'SUCCESS', 'FAILED', 'CANCELLED', 'EXPIRED']).optional(),
});

export const adminWebhookQuerySchema = z.object({
  ...base,
  status: z.enum(['PENDING', 'SUCCESS', 'FAILED']).optional(),
});

export const adminAuditQuerySchema = z.object({
  ...base,
  action: z.string().trim().max(64).optional(),
});
