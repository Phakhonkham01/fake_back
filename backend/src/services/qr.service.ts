import crypto from 'node:crypto';
import { db } from '../config/supabase';
import { env } from '../config/env';
import { ApiError, fromDbError } from '../utils/ApiError';
import { decodeQr, encodeQr, type BankTransferQr, type MerchantPaymentQr, type QrPayload } from '../utils/qr';
import { toAmount } from '../utils/money';
import type { Merchant, PaymentRequest, TransferResult } from '../types';
import { recordAudit } from './audit.service';
import { assertPin } from './auth.service';
import { assertOwnedActiveAccount, lookupByNumber } from './account.service';
import { merchantById, paymentByReference, toPaymentView, type PaymentRequestView } from './merchant.service';
import { buildPaymentPayload, deliverInBackground } from './webhook.service';

/** USER -> USER receive QR. `amount` omitted means "payer decides". */
export async function generateUserQr(input: {
  userId: string;
  accountId: string;
  amount?: number | null;
  reference?: string | null;
  expiresInSeconds?: number | null;
  ip: string;
}): Promise<{ payload: string; decoded: BankTransferQr }> {
  const account = await assertOwnedActiveAccount(input.userId, input.accountId);

  const { data: profile } = await db
    .from('profiles')
    .select('full_name')
    .eq('id', input.userId)
    .maybeSingle<{ full_name: string }>();

  const reference =
    input.reference?.trim().toUpperCase() || `QR-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  const qr: BankTransferQr = {
    type: 'BANK_TRANSFER',
    version: '1.0',
    receiverAccount: account.account_number,
    receiverName: profile?.full_name ?? account.account_name,
    amount: input.amount && input.amount > 0 ? toAmount(input.amount) : null,
    currency: 'LAK',
    reference,
    expiresAt: input.expiresInSeconds
      ? new Date(Date.now() + input.expiresInSeconds * 1000).toISOString()
      : null,
  };

  const payload = encodeQr(qr);

  await recordAudit({
    userId: input.userId,
    action: 'QR_GENERATED',
    entityType: 'bank_accounts',
    entityId: account.id,
    metadata: { reference, amount: qr.amount, account_number: account.account_number },
    ip: input.ip,
  });

  return { payload, decoded: { ...qr, sig: JSON.parse(payload).sig } };
}

export interface QrValidation {
  type: QrPayload['type'];
  payable: boolean;
  reason: string | null;
  amountEditable: boolean;
  amount: number | null;
  currency: 'LAK';
  reference: string;
  receiver?: {
    account_number: string;
    account_name: string;
    holder_name: string;
    is_own: boolean;
  };
  merchant?: {
    merchant_code: string;
    merchant_name: string;
  };
  payment?: PaymentRequestView;
  raw: QrPayload;
}

/**
 * Validates a scanned QR: signature, expiry, and - for merchant QRs - the live
 * DB status. The QR itself is never trusted for amount or paid state.
 */
export async function validateQr(raw: string, userId: string): Promise<QrValidation> {
  const payload = decodeQr(raw);

  if (payload.type === 'BANK_TRANSFER') {
    const receiver = await lookupByNumber(payload.receiverAccount, userId);
    const inactive = receiver.status !== 'ACTIVE';

    return {
      type: 'BANK_TRANSFER',
      payable: !inactive && !receiver.is_own,
      reason: inactive
        ? 'RECEIVER_ACCOUNT_INACTIVE'
        : receiver.is_own
          ? 'SELF_TRANSFER_NOT_ALLOWED'
          : null,
      amountEditable: !payload.amount,
      amount: payload.amount ? toAmount(payload.amount) : null,
      currency: 'LAK',
      reference: payload.reference,
      receiver: {
        account_number: receiver.account_number,
        account_name: receiver.account_name,
        holder_name: receiver.holder_name,
        is_own: receiver.is_own,
      },
      raw: payload,
    };
  }

  await db.rpc('expire_payment_requests');

  const payment = await paymentByReference(payload.paymentReference);
  const merchant = await merchantById(payment.merchant_id);
  const expired = new Date(payment.expires_at).getTime() <= Date.now();

  const reason =
    payment.status === 'SUCCESS'
      ? 'PAYMENT_ALREADY_PAID'
      : payment.status === 'CANCELLED'
        ? 'PAYMENT_CANCELLED'
        : payment.status === 'EXPIRED' || expired
          ? 'PAYMENT_EXPIRED'
          : merchant.status !== 'ACTIVE'
            ? 'MERCHANT_SUSPENDED'
            : null;

  return {
    type: 'MERCHANT_PAYMENT',
    payable: reason === null,
    reason,
    amountEditable: false,
    amount: toAmount(payment.amount),
    currency: 'LAK',
    reference: payment.payment_reference,
    merchant: { merchant_code: merchant.merchant_code, merchant_name: merchant.merchant_name },
    payment: toPaymentView(payment, {
      merchantName: merchant.merchant_name,
      merchantCode: merchant.merchant_code,
    }),
    raw: payload,
  };
}

export interface QrPayInput {
  userId: string;
  senderAccountId: string;
  qrPayload: string;
  amount?: number | null;
  description?: string | null;
  pin: string;
  idempotencyKey?: string | null;
  ip: string;
}

export interface QrPayResult {
  kind: 'BANK_TRANSFER' | 'MERCHANT_PAYMENT';
  transaction: TransferResult;
  payment?: PaymentRequestView;
  webhookQueued?: boolean;
}

/**
 * Single entry point for "pay whatever this QR says". Routes to a plain
 * transfer or to the merchant payment RPC, and fires the merchant webhook
 * after a successful merchant payment.
 */
export async function payQr(input: QrPayInput): Promise<QrPayResult> {
  const payload = decodeQr(input.qrPayload);

  await assertPin(input.userId, input.pin, input.ip);
  await assertOwnedActiveAccount(input.userId, input.senderAccountId);

  if (payload.type === 'BANK_TRANSFER') {
    return payBankTransferQr(input, payload);
  }
  return payMerchantQr(input, payload);
}

async function payBankTransferQr(input: QrPayInput, payload: BankTransferQr): Promise<QrPayResult> {
  // A QR that fixes an amount wins; otherwise the payer must supply one.
  const amount = payload.amount ? toAmount(payload.amount) : toAmount(input.amount);

  if (!amount || amount <= 0) {
    throw ApiError.badRequest('AMOUNT_REQUIRED', 'This QR code does not set an amount - enter one.');
  }
  if (payload.amount && input.amount && toAmount(input.amount) !== toAmount(payload.amount)) {
    throw ApiError.badRequest('AMOUNT_MISMATCH', 'This QR code has a fixed amount that cannot be changed.');
  }

  const { data, error } = await db.rpc('transfer_funds', {
    p_user_id: input.userId,
    p_sender_account_id: input.senderAccountId,
    p_receiver_account_number: payload.receiverAccount,
    p_amount: amount,
    p_description: input.description ?? `QR transfer ${payload.reference}`,
    p_transaction_type: 'QR_TRANSFER',
    p_idempotency_key: input.idempotencyKey ?? null,
    p_payment_request_id: null,
  });

  if (error) {
    await recordAudit({
      userId: input.userId,
      action: 'QR_TRANSFER_FAILED',
      entityType: 'bank_accounts',
      entityId: input.senderAccountId,
      metadata: { reference: payload.reference, amount, reason: error.message },
      ip: input.ip,
    });
    throw fromDbError(error);
  }

  const transaction = data as TransferResult;

  await recordAudit({
    userId: input.userId,
    action: transaction.idempotent_replay ? 'QR_TRANSFER_REPLAYED' : 'QR_TRANSFER_SUCCESS',
    entityType: 'transactions',
    entityId: transaction.id,
    metadata: {
      transaction_reference: transaction.transaction_reference,
      qr_reference: payload.reference,
      amount,
    },
    ip: input.ip,
  });

  return { kind: 'BANK_TRANSFER', transaction };
}

async function payMerchantQr(input: QrPayInput, payload: MerchantPaymentQr): Promise<QrPayResult> {
  const { data, error } = await db.rpc('pay_payment_request', {
    p_user_id: input.userId,
    p_sender_account_id: input.senderAccountId,
    p_payment_reference: payload.paymentReference,
    p_idempotency_key: input.idempotencyKey ?? null,
  });

  if (error) {
    await recordAudit({
      userId: input.userId,
      action: 'MERCHANT_PAYMENT_FAILED',
      entityType: 'payment_requests',
      entityId: payload.paymentReference,
      metadata: { reason: error.message, amount: payload.amount },
      ip: input.ip,
    });
    throw fromDbError(error);
  }

  const result = data as {
    payment: PaymentRequestView & { merchant_id: string };
    transaction: TransferResult;
    idempotent_replay?: boolean;
  };

  const payment = await paymentByReference(result.payment.payment_reference);
  const merchant = await merchantById(payment.merchant_id);

  await recordAudit({
    userId: input.userId,
    action: result.idempotent_replay ? 'MERCHANT_PAYMENT_REPLAYED' : 'MERCHANT_PAYMENT_SUCCESS',
    entityType: 'payment_requests',
    entityId: payment.id,
    metadata: {
      payment_reference: payment.payment_reference,
      transaction_reference: result.transaction.transaction_reference,
      merchant_code: merchant.merchant_code,
      amount: toAmount(payment.amount),
    },
    ip: input.ip,
  });

  const queued = !result.idempotent_replay && !!merchant.callback_url;

  if (queued) {
    deliverInBackground(
      merchant,
      'payment.success',
      buildPaymentPayload(payment, merchant, 'payment.success', result.transaction.transaction_reference),
      payment.id,
    );
  }

  return {
    kind: 'MERCHANT_PAYMENT',
    transaction: result.transaction,
    payment: toPaymentView(payment, {
      merchantName: merchant.merchant_name,
      merchantCode: merchant.merchant_code,
      transactionReference: result.transaction.transaction_reference,
    }),
    webhookQueued: queued,
  };
}

/** Sends a `payment.test` webhook so a merchant can verify their endpoint. */
export async function sendTestWebhook(merchant: Merchant): Promise<void> {
  if (!merchant.callback_url) {
    throw ApiError.badRequest('NO_CALLBACK_URL', 'Set a callback URL first.');
  }

  const fake: PaymentRequest = {
    id: crypto.randomUUID(),
    payment_reference: `PAY-TEST-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    merchant_id: merchant.id,
    amount: 1000,
    currency: 'LAK',
    description: 'Webhook connectivity test',
    order_id: 'TEST-ORDER',
    qr_payload: '',
    status: 'SUCCESS',
    transaction_id: null,
    paid_by_user_id: null,
    expires_at: new Date(Date.now() + 60_000).toISOString(),
    paid_at: new Date().toISOString(),
    created_at: new Date().toISOString(),
  };

  deliverInBackground(
    merchant,
    'payment.test',
    buildPaymentPayload(fake, merchant, 'payment.test', 'TXN-TEST-000000'),
    null,
  );
}

export const paymentExpirySeconds = env.PAYMENT_EXPIRY_SECONDS;
