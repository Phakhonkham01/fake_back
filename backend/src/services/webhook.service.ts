import { db } from '../config/supabase';
import { env } from '../config/env';
import { ApiError } from '../utils/ApiError';
import { signPayload } from '../utils/crypto';
import { logger } from '../utils/logger';
import { toAmount } from '../utils/money';
import type { Merchant, PaymentRequest, WebhookLog } from '../types';

export type WebhookEvent = 'payment.success' | 'payment.expired' | 'payment.cancelled' | 'payment.test';

export interface WebhookPayload {
  event: WebhookEvent;
  payment_reference: string;
  order_id: string | null;
  amount: number;
  currency: 'LAK';
  status: PaymentRequest['status'];
  transaction_reference: string | null;
  merchant_code: string;
  paid_at: string | null;
  created_at: string;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface AttemptResult {
  ok: boolean;
  status: number | null;
  body: string | null;
  error: string | null;
}

/**
 * One HTTP POST attempt. A non-2xx response, a network failure and a timeout
 * are all "not ok" and all get logged with whatever detail we have.
 */
async function attempt(url: string, payload: WebhookPayload, secret: string): Promise<AttemptResult> {
  const body = JSON.stringify(payload);
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const signature = signPayload(secret, timestamp, body);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'user-agent': 'LaoBankSimulator-Webhook/1.0',
        'x-bank-signature': signature,
        'x-bank-timestamp': timestamp,
        'x-bank-event': payload.event,
      },
      body,
      signal: AbortSignal.timeout(env.WEBHOOK_TIMEOUT_MS),
    });

    const text = await response.text().catch(() => '');
    return {
      ok: response.ok,
      status: response.status,
      body: text.slice(0, 2000),
      error: response.ok ? null : `Callback responded with HTTP ${response.status}`,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const timedOut = /abort|timeout/i.test(message);
    return {
      ok: false,
      status: null,
      body: null,
      error: timedOut ? `Callback timed out after ${env.WEBHOOK_TIMEOUT_MS}ms` : message,
    };
  }
}

async function logAttempt(input: {
  merchantId: string;
  paymentRequestId: string | null;
  event: WebhookEvent;
  url: string;
  payload: WebhookPayload;
  attemptIndex: number;
  result: AttemptResult;
}): Promise<void> {
  const { error } = await db.from('webhook_logs').insert({
    merchant_id: input.merchantId,
    payment_request_id: input.paymentRequestId,
    event_type: input.event,
    callback_url: input.url,
    request_payload: input.payload,
    response_status: input.result.status,
    response_body: input.result.body,
    status: input.result.ok ? 'SUCCESS' : 'FAILED',
    retry_count: input.attemptIndex,
    error_message: input.result.error,
  });

  if (error) logger.error('webhook log write failed', error.message);
}

export interface DeliveryOutcome {
  delivered: boolean;
  attempts: number;
  lastStatus: number | null;
  lastError: string | null;
}

/**
 * Delivers a webhook with bounded exponential-backoff retries. Every attempt
 * gets its own webhook_logs row so the merchant can see the whole history.
 */
export async function deliver(
  merchant: Merchant,
  event: WebhookEvent,
  payload: WebhookPayload,
  paymentRequestId: string | null,
): Promise<DeliveryOutcome> {
  const url = merchant.callback_url;

  if (!url) {
    logger.info('webhook skipped: merchant has no callback_url', { merchant: merchant.merchant_code });
    return { delivered: false, attempts: 0, lastStatus: null, lastError: 'NO_CALLBACK_URL' };
  }

  const secret = merchant.webhook_secret || env.WEBHOOK_DEFAULT_SECRET;
  const maxAttempts = Math.max(1, env.WEBHOOK_MAX_RETRIES + 1);
  let last: AttemptResult = { ok: false, status: null, body: null, error: 'not attempted' };

  for (let i = 0; i < maxAttempts; i += 1) {
    if (i > 0) {
      const delay = env.WEBHOOK_RETRY_BASE_DELAY_MS * 2 ** (i - 1);
      logger.info(`webhook retry ${i}/${env.WEBHOOK_MAX_RETRIES} in ${delay}ms`, {
        payment_reference: payload.payment_reference,
      });
      await sleep(delay);
    }

    last = await attempt(url, payload, secret);
    await logAttempt({
      merchantId: merchant.id,
      paymentRequestId,
      event,
      url,
      payload,
      attemptIndex: i,
      result: last,
    });

    if (last.ok) {
      logger.info('webhook delivered', {
        payment_reference: payload.payment_reference,
        attempts: i + 1,
        status: last.status,
      });
      return { delivered: true, attempts: i + 1, lastStatus: last.status, lastError: null };
    }

    logger.warn('webhook attempt failed', {
      payment_reference: payload.payment_reference,
      attempt: i + 1,
      status: last.status,
      error: last.error,
    });
  }

  return { delivered: false, attempts: maxAttempts, lastStatus: last.status, lastError: last.error };
}

export function buildPaymentPayload(
  payment: PaymentRequest,
  merchant: Merchant,
  event: WebhookEvent,
  transactionReference: string | null,
): WebhookPayload {
  return {
    event,
    payment_reference: payment.payment_reference,
    order_id: payment.order_id,
    amount: toAmount(payment.amount),
    currency: payment.currency,
    status: payment.status,
    transaction_reference: transactionReference,
    merchant_code: merchant.merchant_code,
    paid_at: payment.paid_at,
    created_at: payment.created_at,
  };
}

/**
 * Fire-and-forget delivery. Payment success must not depend on the merchant's
 * server being up, so the HTTP response to the payer is never blocked on this.
 */
export function deliverInBackground(
  merchant: Merchant,
  event: WebhookEvent,
  payload: WebhookPayload,
  paymentRequestId: string | null,
): void {
  void deliver(merchant, event, payload, paymentRequestId).catch((error) => {
    logger.error('webhook delivery crashed', error instanceof Error ? error.message : String(error));
  });
}

/** Manual retry of a logged delivery, from the merchant dashboard. */
export async function retryFromLog(merchantId: string, logId: string): Promise<DeliveryOutcome> {
  const { data: log, error } = await db
    .from('webhook_logs')
    .select('*')
    .eq('id', logId)
    .eq('merchant_id', merchantId)
    .maybeSingle<WebhookLog>();

  if (error) throw ApiError.internal('WEBHOOK_LOOKUP_FAILED', error.message);
  if (!log) throw ApiError.notFound('WEBHOOK_LOG_NOT_FOUND');

  const { data: merchant, error: merchantError } = await db
    .from('merchants')
    .select('*')
    .eq('id', merchantId)
    .single<Merchant>();

  if (merchantError) throw ApiError.internal('MERCHANT_LOOKUP_FAILED', merchantError.message);

  return deliver(
    merchant,
    log.event_type as WebhookEvent,
    log.request_payload as WebhookPayload,
    log.payment_request_id,
  );
}
