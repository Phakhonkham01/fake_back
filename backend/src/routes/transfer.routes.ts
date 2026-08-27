import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { validate } from '../middleware/validate';
import { requireAuth } from '../middleware/auth';
import { pinLimiter } from '../middleware/rateLimit';
import {
  accountTransferSchema,
  qrTransferSchema,
  transactionQuerySchema,
} from '../validators/transfer.validators';
import * as controller from '../controllers/transfer.controller';

export const transferRoutes = Router();
export const transactionRoutes = Router();

transferRoutes.use(requireAuth);
transferRoutes.post(
  '/account',
  pinLimiter,
  validate(accountTransferSchema),
  asyncHandler(controller.accountTransfer),
);
transferRoutes.post('/qr', pinLimiter, validate(qrTransferSchema), asyncHandler(controller.qrTransfer));

transactionRoutes.use(requireAuth);
transactionRoutes.get(
  '/',
  validate(transactionQuerySchema, 'query'),
  asyncHandler(controller.listTransactions),
);
transactionRoutes.get('/:id', asyncHandler(controller.getTransaction));
