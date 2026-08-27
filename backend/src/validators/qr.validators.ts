import { z } from 'zod';
import { amount, uuid } from './common.validators';

export const generateQrSchema = z.object({
  accountId: uuid,
  amount: amount.optional().nullable(),
  reference: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{3,32}$/, 'Reference may contain letters, digits and dashes')
    .optional()
    .nullable(),
  expiresInSeconds: z.coerce.number().int().min(30).max(86_400).optional().nullable(),
});

export const validateQrSchema = z.object({
  qrPayload: z.string().min(10, 'qrPayload is required').max(4000),
});
