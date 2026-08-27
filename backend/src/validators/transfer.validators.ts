import { z } from 'zod';
import { accountNumber, amount, description, idempotencyKey, pin, uuid } from './common.validators';

export const accountTransferSchema = z.object({
  senderAccountId: uuid,
  receiverAccountNumber: accountNumber,
  amount,
  description,
  pin,
  idempotencyKey,
});

export const qrTransferSchema = z.object({
  senderAccountId: uuid,
  qrPayload: z.string().min(10, 'qrPayload is required').max(4000),
  amount: amount.optional(),
  description,
  pin,
  idempotencyKey,
});

export const transactionQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  accountId: uuid.optional(),
  type: z.enum(['ACCOUNT_TRANSFER', 'QR_TRANSFER', 'MERCHANT_PAYMENT']).optional(),
  status: z.enum(['PENDING', 'PROCESSING', 'SUCCESS', 'FAILED', 'CANCELLED']).optional(),
  direction: z.enum(['IN', 'OUT']).optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  search: z.string().trim().min(1).max(100).optional(),
});
