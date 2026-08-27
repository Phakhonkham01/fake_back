import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { validate } from '../middleware/validate';
import { requireAuth, requireRole } from '../middleware/auth';
import {
  adminAccountQuerySchema,
  adminAuditQuerySchema,
  adminMerchantQuerySchema,
  adminPaymentQuerySchema,
  adminTransactionQuerySchema,
  adminUserQuerySchema,
  adminWebhookQuerySchema,
} from '../validators/admin.validators';
import * as controller from '../controllers/admin.controller';

export const adminRoutes = Router();

adminRoutes.use(requireAuth, requireRole('ADMIN'));

adminRoutes.get('/dashboard', asyncHandler(controller.dashboard));
adminRoutes.get('/users', validate(adminUserQuerySchema, 'query'), asyncHandler(controller.users));
adminRoutes.get('/accounts', validate(adminAccountQuerySchema, 'query'), asyncHandler(controller.accounts));
adminRoutes.get(
  '/transactions',
  validate(adminTransactionQuerySchema, 'query'),
  asyncHandler(controller.transactions),
);
adminRoutes.get('/merchants', validate(adminMerchantQuerySchema, 'query'), asyncHandler(controller.merchants));
adminRoutes.get('/payments', validate(adminPaymentQuerySchema, 'query'), asyncHandler(controller.payments));
adminRoutes.get('/webhook-logs', validate(adminWebhookQuerySchema, 'query'), asyncHandler(controller.webhookLogs));
adminRoutes.get('/audit-logs', validate(adminAuditQuerySchema, 'query'), asyncHandler(controller.auditLogs));
