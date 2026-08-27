import crypto from 'node:crypto';
import { db } from '../config/supabase';
import { env } from '../config/env';
import { ApiError, fromDbError } from '../utils/ApiError';
import { generateApiKey, randomSecret } from '../utils/crypto';
import { encodeQr, type MerchantPaymentQr } from '../utils/qr';
import { toAmount } from '../utils/money';
import { paginated, range, safeLike, type Paginated } from '../utils/http';
import type { BankAccount, Merchant, PaymentRequest, PaymentStatus, WebhookLog } from '../types';
import { recordAudit } from './audit.service';

export interface MerchantView {
  id: string;
  merchant_name: string;
  merchant_code: string;
  callback_url: string | null;
  api_key_prefix: string;
  webhook_secret: string;
  settlement_account_id: string | null;
  settlement_account_number?: string | null;
  status: Merchant['status'];
  created_at: string;
  updated_at: string;
}

export function toMerchantView(m: Merchant, settlementNumber?: string | null): MerchantView {
  return {
    id: m.id,
    merchant_name: m.merchant_name,
    merchant_code: m.merchant_code,
    callback_url: m.callback_url,
    api_key_prefix: m.api_key_prefix,
    webhook_secret: m.webhook_secret,
    settlement_account_id: m.settlement_account_id,
    settlement_account_number: settlementNumber ?? null,
    status: m.status,
    created_at: m.created_at,
    updated_at: m.updated_at,
  };
}

function slugCode(name: string): string {
  const slug = name.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
  return `MCH-${slug || 'MERCHANT'}`;
}

async function uniqueMerchantCode(name: string): Promise<string> {
  const base = slugCode(name);
  for (let i = 0; i < 6; i += 1) {
    const code = i === 0 ? base : `${base}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const { data, error } = await db.from('merchants').select('id').eq('merchant_code', code).maybeSingle();
    if (error) throw ApiError.internal('MERCHANT_LOOKUP_FAILED', error.message);
    if (!data) return code;
  }
  throw ApiError.internal('MERCHANT_CODE_GENERATION_FAILED');
}

/**
 * Turns a user into a merchant: creates the merchant row, issues the API key
 * (returned exactly once - only its hash is stored) and promotes the role.
 */
export async function createMerchantProfile(input: {
  userId: string;
  merchantName: string;
  callbackUrl?: string | null;
  ip: string;
}): Promise<{ merchant: MerchantView; apiKey: string }> {
  const { data: existing, error: existingError } = await db
    .from('merchants')
    .select('id')
    .eq('user_id', input.userId)
    .maybeSingle();

  if (existingError) throw ApiError.internal('MERCHANT_LOOKUP_FAILED', existingError.message);
  if (existing) throw ApiError.conflict('MERCHANT_ALREADY_EXISTS', 'This account already has a merchant profile.');

  const { data: account, error: accountError } = await db
    .from('bank_accounts')
    .select('*')
    .eq('user_id', input.userId)
    .eq('status', 'ACTIVE')
    .order('is_primary', { ascending: false })
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle<BankAccount>();

  if (accountError) throw ApiError.internal('ACCOUNT_LOOKUP_FAILED', accountError.message);
  if (!account) throw ApiError.conflict('NO_ACTIVE_ACCOUNT', 'An active bank account is required first.');

  const { apiKey, hash, prefix } = generateApiKey();

  const { data: merchant, error } = await db
    .from('merchants')
    .insert({
      user_id: input.userId,
      merchant_name: input.merchantName,
      merchant_code: await uniqueMerchantCode(input.merchantName),
      callback_url: input.callbackUrl ?? null,
      api_key_hash: hash,
      api_key_prefix: prefix,
      webhook_secret: randomSecret(24),
      settlement_account_id: account.id,
    })
    .select('*')
    .single<Merchant>();

  if (error) throw fromDbError(error);

  const { error: roleError } = await db.from('profiles').update({ role: 'MERCHANT' }).eq('id', input.userId);
  if (roleError) throw fromDbError(roleError);

  await recordAudit({
    userId: input.userId,
    action: 'MERCHANT_CREATED',
    entityType: 'merchants',
    entityId: merchant.id,
    metadata: { merchant_code: merchant.merchant_code, settlement_account: account.account_number },
    ip: input.ip,
  });

  return { merchant: toMerchantView(merchant, account.account_number), apiKey };
}

export async function rotateApiKey(merchantId: string, userId: string, ip: string): Promise<{ apiKey: string }> {
  const { apiKey, hash, prefix } = generateApiKey();

  const { error } = await db
    .from('merchants')
    .update({ api_key_hash: hash, api_key_prefix: prefix })
    .eq('id', merchantId);

  if (error) throw fromDbError(error);

  await recordAudit({
    userId,
    action: 'MERCHANT_API_KEY_ROTATED',
    entityType: 'merchants',
    entityId: merchantId,
    ip,
  });

  return { apiKey };
}

export async function updateCallbackUrl(
  merchantId: string,
  userId: string,
  callbackUrl: string | null,
  ip: string,
): Promise<MerchantView> {
  const { data, error } = await db
    .from('merchants')
    .update({ callback_url: callbackUrl })
    .eq('id', merchantId)
    .select('*')
    .single<Merchant>();

  if (error) throw fromDbError(error);

  await recordAudit({
    userId,
    action: 'MERCHANT_CALLBACK_UPDATED',
    entityType: 'merchants',
    entityId: merchantId,
    metadata: { callback_url: callbackUrl },
    ip,
  });

  return toMerchantView(data);
}

export async function setSettlementAccount(
  merchant: Merchant,
  accountId: string,
  ip: string,
): Promise<MerchantView> {
  const { data: account, error: accountError } = await db
    .from('bank_accounts')
    .select('*')
    .eq('id', accountId)
    .maybeSingle<BankAccount>();

  if (accountError) throw ApiError.internal('ACCOUNT_LOOKUP_FAILED', accountError.message);
  if (!account) throw ApiError.notFound('ACCOUNT_NOT_FOUND');
  if (account.user_id !== merchant.user_id) {
    throw ApiError.forbidden('ACCOUNT_FORBIDDEN', 'That account does not belong to this merchant.');
  }

  const { data, error } = await db
    .from('merchants')
    .update({ settlement_account_id: accountId })
    .eq('id', merchant.id)
    .select('*')
    .single<Merchant>();

  if (error) throw fromDbError(error);

  await recordAudit({
    userId: merchant.user_id,
    action: 'MERCHANT_SETTLEMENT_ACCOUNT_UPDATED',
    entityType: 'merchants',
    entityId: merchant.id,
    metadata: { account_number: account.account_number },
    ip,
  });

  return toMerchantView(data, account.account_number);
}

export interface PaymentRequestView {
  id: string;
  payment_reference: string;
  merchant_id: string;
  merchant_name?: string;
  merchant_code?: string;
  amount: number;
  currency: 'LAK';
  description: string | null;
  order_id: string | null;
  qr_payload: string;
  status: PaymentStatus;
  transaction_id: string | null;
  transaction_reference?: string | null;
  expires_at: string;
  paid_at: string | null;
  created_at: string;
  is_expired: boolean;
}

export function toPaymentView(
  payment: PaymentRequest,
  extra: { merchantName?: string; merchantCode?: string; transactionReference?: string | null } = {},
): PaymentRequestView {
  return {
    id: payment.id,
    payment_reference: payment.payment_reference,
    merchant_id: payment.merchant_id,
    merchant_name: extra.merchantName,
    merchant_code: extra.merchantCode,
    amount: toAmount(payment.amount),
    currency: payment.currency,
    description: payment.description,
    order_id: payment.order_id,
    qr_payload: payment.qr_payload,
    status: payment.status,
    transaction_id: payment.transaction_id,
    transaction_reference: extra.transactionReference ?? null,
    expires_at: payment.expires_at,
    paid_at: payment.paid_at,
    created_at: payment.created_at,
    is_expired: payment.status !== 'SUCCESS' && new Date(payment.expires_at).getTime() <= Date.now(),
  };
}

function paymentReference(): string {
  const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `PAY-${day}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

/**
 * Creates a payment request and its signed QR payload. The QR embeds only the
 * payment reference plus display data - a scanner always re-validates against
 * the DB, so the QR is never the source of truth for amount or status.
 */
export async function createPaymentRequest(input: {
  merchant: Merchant;
  amount: number;
  description?: string | null;
  orderId?: string | null;
  expiresInSeconds?: number;
  ip: string;
}): Promise<PaymentRequestView> {
  if (input.amount <= 0) throw ApiError.badRequest('INVALID_AMOUNT', 'Amount must be greater than zero.');

  const ttl = input.expiresInSeconds ?? env.PAYMENT_EXPIRY_SECONDS;
  const expiresAt = new Date(Date.now() + ttl * 1000).toISOString();

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const reference = paymentReference();

    const qr: MerchantPaymentQr = {
      type: 'MERCHANT_PAYMENT',
      version: '1.0',
      merchantCode: input.merchant.merchant_code,
      merchantName: input.merchant.merchant_name,
      paymentReference: reference,
      orderId: input.orderId ?? null,
      amount: toAmount(input.amount),
      currency: 'LAK',
      description: input.description ?? null,
      expiresAt,
    };

    const { data, error } = await db
      .from('payment_requests')
      .insert({
        payment_reference: reference,
        merchant_id: input.merchant.id,
        amount: input.amount,
        description: input.description ?? null,
        order_id: input.orderId ?? null,
        qr_payload: encodeQr(qr),
        expires_at: expiresAt,
      })
      .select('*')
      .single<PaymentRequest>();

    if (!error) {
      await recordAudit({
        userId: input.merchant.user_id,
        action: 'PAYMENT_REQUEST_CREATED',
        entityType: 'payment_requests',
        entityId: data.id,
        metadata: { payment_reference: reference, amount: toAmount(input.amount), order_id: input.orderId ?? null },
        ip: input.ip,
      });

      return toPaymentView(data, {
        merchantName: input.merchant.merchant_name,
        merchantCode: input.merchant.merchant_code,
      });
    }

    // Duplicate payment_reference: retry. Duplicate order_id: caller error.
    if (error.code === '23505' && /order/i.test(error.message)) {
      throw ApiError.conflict('ORDER_ID_ALREADY_USED', 'A payment request already exists for that order ID.');
    }
    if (error.code !== '23505') throw fromDbError(error);
  }

  throw ApiError.internal('PAYMENT_REFERENCE_GENERATION_FAILED');
}

export async function listPaymentRequests(
  merchantId: string,
  opts: { page: number; pageSize: number; status?: PaymentStatus; search?: string },
): Promise<Paginated<PaymentRequestView>> {
  await db.rpc('expire_payment_requests');

  const [from, to] = range(opts.page, opts.pageSize);

  let query = db
    .from('payment_requests')
    .select('*, transactions!payment_requests_transaction_id_fkey(transaction_reference)', { count: 'exact' })
    .eq('merchant_id', merchantId)
    .order('created_at', { ascending: false })
    .range(from, to);

  if (opts.status) query = query.eq('status', opts.status);

  const term = opts.search ? safeLike(opts.search) : '';
  if (term) {
    query = query.or(`payment_reference.ilike.*${term}*,order_id.ilike.*${term}*`);
  }

  const { data, error, count } = await query;
  if (error) throw ApiError.internal('PAYMENT_LIST_FAILED', error.message);

  const items = ((data ?? []) as unknown as PaymentRowWithTxn[]).map((row) =>
    toPaymentView(row, { transactionReference: txnRef(row) }),
  );

  return paginated(items, opts.page, opts.pageSize, count ?? 0);
}

type PaymentRowWithTxn = PaymentRequest & {
  transactions: { transaction_reference: string } | { transaction_reference: string }[] | null;
};

function txnRef(row: PaymentRowWithTxn): string | null {
  const txn = Array.isArray(row.transactions) ? row.transactions[0] : row.transactions;
  return txn?.transaction_reference ?? null;
}

/** Accepts either the row UUID or the human payment reference. */
export async function getPaymentRequest(merchantId: string, idOrReference: string): Promise<PaymentRequestView> {
  await db.rpc('expire_payment_requests');

  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrReference);

  const query = db
    .from('payment_requests')
    .select('*, transactions!payment_requests_transaction_id_fkey(transaction_reference)')
    .eq('merchant_id', merchantId);

  const { data, error } = await (isUuid
    ? query.eq('id', idOrReference)
    : query.eq('payment_reference', idOrReference.toUpperCase())
  ).maybeSingle();

  if (error) throw ApiError.internal('PAYMENT_LOOKUP_FAILED', error.message);
  if (!data) throw ApiError.notFound('PAYMENT_REQUEST_NOT_FOUND');

  const row = data as unknown as PaymentRowWithTxn;
  return toPaymentView(row, { transactionReference: txnRef(row) });
}

export async function cancelPaymentRequest(
  merchant: Merchant,
  id: string,
  ip: string,
): Promise<PaymentRequestView> {
  const { data: existing, error: lookupError } = await db
    .from('payment_requests')
    .select('*')
    .eq('id', id)
    .eq('merchant_id', merchant.id)
    .maybeSingle<PaymentRequest>();

  if (lookupError) throw ApiError.internal('PAYMENT_LOOKUP_FAILED', lookupError.message);
  if (!existing) throw ApiError.notFound('PAYMENT_REQUEST_NOT_FOUND');
  if (existing.status === 'SUCCESS') {
    throw ApiError.conflict('PAYMENT_ALREADY_PAID', 'A paid payment request cannot be cancelled.');
  }
  if (existing.status !== 'PENDING') {
    throw ApiError.conflict('PAYMENT_NOT_CANCELLABLE', `Status is already ${existing.status}.`);
  }

  const { data, error } = await db
    .from('payment_requests')
    .update({ status: 'CANCELLED' })
    .eq('id', id)
    .select('*')
    .single<PaymentRequest>();

  if (error) throw fromDbError(error);

  await recordAudit({
    userId: merchant.user_id,
    action: 'PAYMENT_REQUEST_CANCELLED',
    entityType: 'payment_requests',
    entityId: id,
    metadata: { payment_reference: data.payment_reference },
    ip,
  });

  return toPaymentView(data, {
    merchantName: merchant.merchant_name,
    merchantCode: merchant.merchant_code,
  });
}

export async function listWebhookLogs(
  merchantId: string,
  opts: { page: number; pageSize: number; status?: WebhookLog['status'] },
): Promise<Paginated<WebhookLog>> {
  const [from, to] = range(opts.page, opts.pageSize);

  let query = db
    .from('webhook_logs')
    .select('*', { count: 'exact' })
    .eq('merchant_id', merchantId)
    .order('created_at', { ascending: false })
    .range(from, to);

  if (opts.status) query = query.eq('status', opts.status);

  const { data, error, count } = await query;
  if (error) throw ApiError.internal('WEBHOOK_LIST_FAILED', error.message);

  return paginated((data ?? []) as WebhookLog[], opts.page, opts.pageSize, count ?? 0);
}

export async function merchantStats(merchantId: string): Promise<Record<string, number>> {
  await db.rpc('expire_payment_requests');

  const { data, error } = await db
    .from('payment_requests')
    .select('status, amount')
    .eq('merchant_id', merchantId);

  if (error) throw ApiError.internal('MERCHANT_STATS_FAILED', error.message);

  const rows = (data ?? []) as { status: PaymentStatus; amount: number | string }[];
  const paid = rows.filter((r) => r.status === 'SUCCESS');

  return {
    total_requests: rows.length,
    pending: rows.filter((r) => r.status === 'PENDING').length,
    paid: paid.length,
    expired: rows.filter((r) => r.status === 'EXPIRED').length,
    cancelled: rows.filter((r) => r.status === 'CANCELLED').length,
    total_collected: Math.round(paid.reduce((sum, r) => sum + toAmount(r.amount), 0) * 100) / 100,
  };
}

/** Loads a merchant by id (used after a payment to build the webhook). */
export async function merchantById(merchantId: string): Promise<Merchant> {
  const { data, error } = await db.from('merchants').select('*').eq('id', merchantId).maybeSingle<Merchant>();
  if (error) throw ApiError.internal('MERCHANT_LOOKUP_FAILED', error.message);
  if (!data) throw ApiError.notFound('MERCHANT_NOT_FOUND');
  return data;
}

export async function paymentByReference(reference: string): Promise<PaymentRequest> {
  const { data, error } = await db
    .from('payment_requests')
    .select('*')
    .eq('payment_reference', reference.trim().toUpperCase())
    .maybeSingle<PaymentRequest>();

  if (error) throw ApiError.internal('PAYMENT_LOOKUP_FAILED', error.message);
  if (!data) throw ApiError.notFound('PAYMENT_REQUEST_NOT_FOUND', 'That payment request does not exist.');
  return data;
}
