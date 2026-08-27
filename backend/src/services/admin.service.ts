import { db } from '../config/supabase';
import { ApiError } from '../utils/ApiError';
import { toAmount } from '../utils/money';
import { paginated, range, safeLike, type Paginated } from '../utils/http';
import type { AccountStatus, MerchantStatus, PaymentStatus, UserRole, WebhookStatus } from '../types';

export interface AdminStats {
  users: number;
  users_by_role: Record<string, number>;
  accounts: number;
  total_balance: number;
  merchants: number;
  transactions: number;
  transactions_today: number;
  volume_today: number;
  volume_total: number;
  payment_requests: number;
  payments_by_status: Record<string, number>;
  webhooks: number;
  webhooks_failed: number;
}

export async function dashboard(): Promise<{ stats: AdminStats; recentTransactions: unknown[]; recentAudit: unknown[] }> {
  await db.rpc('expire_payment_requests');

  const { data: stats, error } = await db.rpc('admin_stats');
  if (error) throw ApiError.internal('ADMIN_STATS_FAILED', error.message);

  const { data: recentTransactions, error: txnError } = await db
    .from('transactions')
    .select('id, transaction_reference, amount, transaction_type, status, created_at')
    .order('created_at', { ascending: false })
    .limit(10);

  if (txnError) throw ApiError.internal('TRANSACTION_LIST_FAILED', txnError.message);

  const { data: recentAudit, error: auditError } = await db
    .from('audit_logs')
    .select('id, action, entity_type, entity_id, created_at, ip_address, profiles(full_name, email)')
    .order('created_at', { ascending: false })
    .limit(10);

  if (auditError) throw ApiError.internal('AUDIT_LIST_FAILED', auditError.message);

  const raw = stats as Record<string, unknown>;

  return {
    stats: {
      ...(raw as unknown as AdminStats),
      total_balance: toAmount(raw.total_balance),
      volume_today: toAmount(raw.volume_today),
      volume_total: toAmount(raw.volume_total),
    },
    recentTransactions: recentTransactions ?? [],
    recentAudit: recentAudit ?? [],
  };
}

export interface ListOpts {
  page: number;
  pageSize: number;
  search?: string;
}

export async function listUsers(
  opts: ListOpts & { role?: UserRole },
): Promise<Paginated<unknown>> {
  const [from, to] = range(opts.page, opts.pageSize);

  let query = db
    .from('profiles')
    .select('id, full_name, phone, email, national_id, role, created_at, bank_accounts(id, account_number, balance, status)', {
      count: 'exact',
    })
    .order('created_at', { ascending: false })
    .range(from, to);

  if (opts.role) query = query.eq('role', opts.role);

  const term = opts.search ? safeLike(opts.search) : '';
  if (term) {
    query = query.or(`full_name.ilike.*${term}*,email.ilike.*${term}*,phone.ilike.*${term}*`);
  }

  const { data, error, count } = await query;
  if (error) throw ApiError.internal('USER_LIST_FAILED', error.message);

  const items = (data ?? []).map((row) => {
    const user = row as { bank_accounts?: { balance: number | string }[] };
    const accounts = user.bank_accounts ?? [];
    return {
      ...row,
      account_count: accounts.length,
      total_balance: Math.round(accounts.reduce((s, a) => s + toAmount(a.balance), 0) * 100) / 100,
    };
  });

  return paginated(items, opts.page, opts.pageSize, count ?? 0);
}

export async function listAccounts(
  opts: ListOpts & { status?: AccountStatus },
): Promise<Paginated<unknown>> {
  const [from, to] = range(opts.page, opts.pageSize);

  let query = db
    .from('bank_accounts')
    .select('*, profiles(full_name, email, role)', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, to);

  if (opts.status) query = query.eq('status', opts.status);

  const term = opts.search ? safeLike(opts.search) : '';
  if (term) {
    query = query.or(`account_number.ilike.*${term}*,account_name.ilike.*${term}*`);
  }

  const { data, error, count } = await query;
  if (error) throw ApiError.internal('ACCOUNT_LIST_FAILED', error.message);

  const items = (data ?? []).map((row) => ({ ...row, balance: toAmount((row as { balance: unknown }).balance) }));
  return paginated(items, opts.page, opts.pageSize, count ?? 0);
}

export async function listMerchants(
  opts: ListOpts & { status?: MerchantStatus },
): Promise<Paginated<unknown>> {
  const [from, to] = range(opts.page, opts.pageSize);

  let query = db
    .from('merchants')
    .select(
      'id, merchant_name, merchant_code, callback_url, api_key_prefix, status, created_at, profiles(full_name, email)',
      { count: 'exact' },
    )
    .order('created_at', { ascending: false })
    .range(from, to);

  if (opts.status) query = query.eq('status', opts.status);

  const term = opts.search ? safeLike(opts.search) : '';
  if (term) {
    query = query.or(`merchant_name.ilike.*${term}*,merchant_code.ilike.*${term}*`);
  }

  const { data, error, count } = await query;
  if (error) throw ApiError.internal('MERCHANT_LIST_FAILED', error.message);

  return paginated(data ?? [], opts.page, opts.pageSize, count ?? 0);
}

export async function listPayments(
  opts: ListOpts & { status?: PaymentStatus },
): Promise<Paginated<unknown>> {
  await db.rpc('expire_payment_requests');

  const [from, to] = range(opts.page, opts.pageSize);

  let query = db
    .from('payment_requests')
    .select(
      'id, payment_reference, amount, currency, description, order_id, status, expires_at, paid_at, created_at, merchants(merchant_name, merchant_code), transactions!payment_requests_transaction_id_fkey(transaction_reference)',
      { count: 'exact' },
    )
    .order('created_at', { ascending: false })
    .range(from, to);

  if (opts.status) query = query.eq('status', opts.status);

  const term = opts.search ? safeLike(opts.search) : '';
  if (term) {
    query = query.or(`payment_reference.ilike.*${term}*,order_id.ilike.*${term}*`);
  }

  const { data, error, count } = await query;
  if (error) throw ApiError.internal('PAYMENT_LIST_FAILED', error.message);

  const items = (data ?? []).map((row) => ({ ...row, amount: toAmount((row as { amount: unknown }).amount) }));
  return paginated(items, opts.page, opts.pageSize, count ?? 0);
}

export async function listWebhookLogs(
  opts: ListOpts & { status?: WebhookStatus },
): Promise<Paginated<unknown>> {
  const [from, to] = range(opts.page, opts.pageSize);

  let query = db
    .from('webhook_logs')
    .select('*, merchants(merchant_name, merchant_code)', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, to);

  if (opts.status) query = query.eq('status', opts.status);
  if (opts.search) query = query.ilike('callback_url', `%${safeLike(opts.search)}%`);

  const { data, error, count } = await query;
  if (error) throw ApiError.internal('WEBHOOK_LIST_FAILED', error.message);

  return paginated(data ?? [], opts.page, opts.pageSize, count ?? 0);
}

export async function listAuditLogs(opts: ListOpts & { action?: string }): Promise<Paginated<unknown>> {
  const [from, to] = range(opts.page, opts.pageSize);

  let query = db
    .from('audit_logs')
    .select('*, profiles(full_name, email, role)', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, to);

  if (opts.action) query = query.eq('action', opts.action);
  if (opts.search) query = query.ilike('action', `%${safeLike(opts.search)}%`);

  const { data, error, count } = await query;
  if (error) throw ApiError.internal('AUDIT_LIST_FAILED', error.message);

  return paginated(data ?? [], opts.page, opts.pageSize, count ?? 0);
}
