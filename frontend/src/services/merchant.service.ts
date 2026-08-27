import { api, unwrap } from './apiClient';
import type { Merchant, MerchantStats, Paginated, PaymentRequest, WebhookLog } from '../types';

export interface CreatePaymentPayload {
  amount: number;
  description?: string | null;
  orderId?: string | null;
  expiresInSeconds?: number;
}

export const merchantApi = {
  register: (merchantName: string, callbackUrl?: string | null) =>
    unwrap<{ merchant: Merchant; apiKey: string }>(
      api.post('/merchant/register', { merchantName, callbackUrl: callbackUrl || null }),
    ),

  me: () => unwrap<{ merchant: Merchant; stats: MerchantStats }>(api.get('/merchant/me')),

  createPayment: (payload: CreatePaymentPayload) =>
    unwrap<{ payment: PaymentRequest }>(api.post('/merchant/payment-requests', payload)),

  payments: (params: { page?: number; pageSize?: number; status?: string; search?: string } = {}) =>
    unwrap<Paginated<PaymentRequest>>(api.get('/merchant/payment-requests', { params })),

  payment: (id: string) =>
    unwrap<{ payment: PaymentRequest }>(api.get(`/merchant/payment-requests/${id}`)),

  cancelPayment: (id: string) =>
    unwrap<{ payment: PaymentRequest }>(api.post(`/merchant/payment-requests/${id}/cancel`)),

  updateCallbackUrl: (callbackUrl: string | null) =>
    unwrap<{ merchant: Merchant }>(api.put('/merchant/callback-url', { callbackUrl })),

  setSettlementAccount: (accountId: string) =>
    unwrap<{ merchant: Merchant }>(api.put('/merchant/settlement-account', { accountId })),

  rotateApiKey: () => unwrap<{ apiKey: string }>(api.post('/merchant/api-key/rotate')),

  webhookLogs: (params: { page?: number; pageSize?: number; status?: string } = {}) =>
    unwrap<Paginated<WebhookLog>>(api.get('/merchant/webhook-logs', { params })),

  retryWebhook: (id: string) =>
    unwrap<{ delivered: boolean; attempts: number; lastStatus: number | null; lastError: string | null }>(
      api.post(`/merchant/webhook-logs/${id}/retry`),
    ),

  testWebhook: () =>
    unwrap<{ queued: boolean; callbackUrl: string | null }>(api.post('/merchant/webhooks/test')),
};
