import { z } from 'zod';
import { accountNumber } from './common.validators';

export const createAccountSchema = z.object({
  accountName: z.string().trim().min(3, 'Account name is too short').max(80),
});

export const accountNumberParam = z.object({ accountNumber });
