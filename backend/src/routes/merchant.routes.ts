import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { validate } from '../middleware/validate';
import { requireAuth } from '../middleware/auth';
import { merchantAuth } from '../middleware/merchantAuth';
import {
  createMerchantSchema,
  createPaymentRequestSchema,
  paymentQuerySchema,
  settlementAccountSchema,
  updateCallbackSchema,
  webhookQuerySchema,
} from '../validators/merchant.validators';
import * as controller from '../controllers/merchant.controller';

export const merchantRoutes = Router();

// Becoming a merchant only needs a logged-in user, not an existing merchant.
merchantRoutes.post(
  '/register',
  requireAuth,
  validate(createMerchantSchema),
  asyncHandler(controller.createProfile),
);

// Everything below accepts either a MERCHANT session or an X-Api-Key header.
merchantRoutes.use(merchantAuth);

merchantRoutes.get('/me', asyncHandler(controller.profile));

merchantRoutes.post(
  '/payment-requests',
  validate(createPaymentRequestSchema),
  asyncHandler(controller.createPaymentRequest),
);
merchantRoutes.get(
  '/payment-requests',
  validate(paymentQuerySchema, 'query'),
  asyncHandler(controller.listPaymentRequests),
);
merchantRoutes.get('/payment-requests/:id', asyncHandler(controller.getPaymentRequest));
merchantRoutes.post('/payment-requests/:id/cancel', asyncHandler(controller.cancelPaymentRequest));

merchantRoutes.put('/callback-url', validate(updateCallbackSchema), asyncHandler(controller.updateCallbackUrl));
merchantRoutes.put(
  '/settlement-account',
  validate(settlementAccountSchema),
  asyncHandler(controller.setSettlementAccount),
);
merchantRoutes.post('/api-key/rotate', asyncHandler(controller.rotateApiKey));

merchantRoutes.get('/webhook-logs', validate(webhookQuerySchema, 'query'), asyncHandler(controller.listWebhookLogs));
merchantRoutes.post('/webhook-logs/:id/retry', asyncHandler(controller.retryWebhook));
merchantRoutes.post('/webhooks/test', asyncHandler(controller.testWebhook));
