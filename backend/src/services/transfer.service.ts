import { db } from '../config/supabase';
import { ApiError, fromDbError } from '../utils/ApiError';
import { toAmount } from '../utils/money';
import { paginated, range, safeLike, type Paginated } from '../utils/http';
import type { TransactionStatus, TransactionType, TransferResult } from '../types';
import { recordAudit } from './audit.service';
import { assertPin } from './auth.service';
import { assertOwnedActiveAccount } from './account.service';

const TXN_SELECT = `
  id, transaction_reference, amount, currency, transaction_type, status, description,
  payment_request_id, created_at, completed_at,
  sender_account_id, receiver_account_id,
  sender:bank_accounts!transactions_sender_account_id_fkey(
    id, account_number, account_name, user_id, profiles(full_name)
  ),
  receiver:bank_accounts!transactions_receiver_account_id_fkey(
    id, account_number, account_name, user_id, profiles(full_name)
  )
`;

interface AccountLeg {
  id: string;
  account_number: string;
  account_name: string;
  user_id: string;
  profiles: { full_name: string } | { full_name: string }[] | null;
}

interface RawTransaction {
  id: string;
  transaction_reference: string;
  amount: number | string;
  currency: 'LAK';
  transaction_type: TransactionType;
  status: TransactionStatus;
  description: string | null;
  payment_request_id: string | null;
  created_at: string;
  completed_at: string | null;
  sender_account_id: string | null;
  receiver_account_id: string | null;
  sender: AccountLeg | AccountLeg[] | null;
  receiver: AccountLeg | AccountLeg[] | null;
}

export interface TransactionView {
  id: string;
  transaction_reference: string;
  amount: number;
  currency: 'LAK';
  transaction_type: TransactionType;
  status: TransactionStatus;
  description: string | null;
  payment_request_id: string | null;
  created_at: string;
  completed_at: string | null;
  direction: 'IN' | 'OUT' | 'SELF' | 'NONE';
  counterparty: { account_number: string | null; name: string | null };
  sender: { account_id: string | null; account_number: string | null; account_name: string | null; holder_name: string | null };
  receiver: { account_id: string | null; account_number: string | null; account_name: string | null; holder_name: string | null };
}

const one = <T,>(value: T | T[] | null): T | null =>
  Array.isArray(value) ? (value[0] ?? null) : value;

const holder = (leg: AccountLeg | null): string | null => {
  if (!leg) return null;
  const profile = one(leg.profiles);
  return profile?.full_name ?? leg.account_name;
};

function toView(raw: RawTransaction, ownedAccountIds: Set<string>): TransactionView {
  const sender = one(raw.sender);
  const receiver = one(raw.receiver);

  const ownsSender = !!raw.sender_account_id && ownedAccountIds.has(raw.sender_account_id);
  const ownsReceiver = !!raw.receiver_account_id && ownedAccountIds.has(raw.receiver_account_id);

  const direction: TransactionView['direction'] =
    ownsSender && ownsReceiver ? 'SELF' : ownsSender ? 'OUT' : ownsReceiver ? 'IN' : 'NONE';

  const counterpartyLeg = direction === 'IN' ? sender : receiver;

  return {
    id: raw.id,
    transaction_reference: raw.transaction_reference,
    amount: toAmount(raw.amount),
    currency: raw.currency,
    transaction_type: raw.transaction_type,
    status: raw.status,
    description: raw.description,
    payment_request_id: raw.payment_request_id,
    created_at: raw.created_at,
    completed_at: raw.completed_at,
    direction,
    counterparty: {
      account_number: counterpartyLeg?.account_number ?? null,
      name: holder(counterpartyLeg),
    },
    sender: {
      account_id: raw.sender_account_id,
      account_number: sender?.account_number ?? null,
      account_name: sender?.account_name ?? null,
      holder_name: holder(sender),
    },
    receiver: {
      account_id: raw.receiver_account_id,
      account_number: receiver?.account_number ?? null,
      account_name: receiver?.account_name ?? null,
      holder_name: holder(receiver),
    },
  };
}

async function ownedAccountIds(userId: string): Promise<string[]> {
  const { data, error } = await db.from('bank_accounts').select('id').eq('user_id', userId);
  if (error) throw ApiError.internal('ACCOUNT_LIST_FAILED', error.message);
  return (data ?? []).map((row) => (row as { id: string }).id);
}

export interface TransferInput {
  userId: string;
  senderAccountId: string;
  receiverAccountNumber: string;
  amount: number;
  description?: string;
  pin: string;
  idempotencyKey?: string;
  transactionType?: Extract<TransactionType, 'ACCOUNT_TRANSFER' | 'QR_TRANSFER'>;
  ip: string;
}

/**
 * Account-number transfer. PIN first, then a single RPC call that performs the
 * whole debit/credit/record/notify sequence atomically inside Postgres.
 */
export async function transfer(input: TransferInput): Promise<TransferResult> {
  if (input.amount <= 0) throw ApiError.badRequest('INVALID_AMOUNT', 'Amount must be greater than zero.');

  await assertPin(input.userId, input.pin, input.ip);

  // Fail fast with a clear error before touching the money path.
  await assertOwnedActiveAccount(input.userId, input.senderAccountId);

  const { data, error } = await db.rpc('transfer_funds', {
    p_user_id: input.userId,
    p_sender_account_id: input.senderAccountId,
    p_receiver_account_number: input.receiverAccountNumber,
    p_amount: input.amount,
    p_description: input.description ?? null,
    p_transaction_type: input.transactionType ?? 'ACCOUNT_TRANSFER',
    p_idempotency_key: input.idempotencyKey ?? null,
    p_payment_request_id: null,
  });

  if (error) {
    await recordAudit({
      userId: input.userId,
      action: 'TRANSFER_FAILED',
      entityType: 'bank_accounts',
      entityId: input.senderAccountId,
      metadata: {
        receiver_account_number: input.receiverAccountNumber,
        amount: input.amount,
        reason: error.message,
      },
      ip: input.ip,
    });
    throw fromDbError(error);
  }

  const result = data as TransferResult;

  await recordAudit({
    userId: input.userId,
    action: result.idempotent_replay ? 'TRANSFER_REPLAYED' : 'TRANSFER_SUCCESS',
    entityType: 'transactions',
    entityId: result.id,
    metadata: {
      transaction_reference: result.transaction_reference,
      amount: toAmount(result.amount),
      receiver_account_number: result.receiver.account_number,
      transaction_type: result.transaction_type,
    },
    ip: input.ip,
  });

  return result;
}

export interface ListTransactionsOptions {
  page: number;
  pageSize: number;
  accountId?: string;
  type?: TransactionType;
  status?: TransactionStatus;
  direction?: 'IN' | 'OUT';
  from?: string;
  to?: string;
  search?: string;
}

export async function listTransactions(
  userId: string,
  opts: ListTransactionsOptions,
): Promise<Paginated<TransactionView>> {
  const ids = await ownedAccountIds(userId);
  if (ids.length === 0) return paginated<TransactionView>([], opts.page, opts.pageSize, 0);

  const scope = opts.accountId ? [opts.accountId] : ids;
  if (opts.accountId && !ids.includes(opts.accountId)) {
    throw ApiError.forbidden('ACCOUNT_FORBIDDEN', 'That account does not belong to you.');
  }

  const list = scope.join(',');
  const [from, to] = range(opts.page, opts.pageSize);

  let query = db
    .from('transactions')
    .select(TXN_SELECT, { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, to);

  // Repeating `or=` would be ambiguous, so ownership and search are combined
  // into a single grouped filter: and(or(...), or(...)).
  const groups: string[] = [];

  if (opts.direction === 'IN') query = query.in('receiver_account_id', scope);
  else if (opts.direction === 'OUT') query = query.in('sender_account_id', scope);
  else groups.push(`or(sender_account_id.in.(${list}),receiver_account_id.in.(${list}))`);

  const term = opts.search ? safeLike(opts.search) : '';
  if (term) groups.push(`or(transaction_reference.ilike.*${term}*,description.ilike.*${term}*)`);

  if (groups.length === 1) {
    // Strip the wrapper: .or() already supplies the outer or=( ).
    query = query.or(groups[0]!.slice(3, -1));
  } else if (groups.length > 1) {
    query = query.or(`and(${groups.join(',')})`);
  }

  if (opts.type) query = query.eq('transaction_type', opts.type);
  if (opts.status) query = query.eq('status', opts.status);
  if (opts.from) query = query.gte('created_at', opts.from);
  if (opts.to) query = query.lte('created_at', opts.to);

  const { data, error, count } = await query;
  if (error) throw ApiError.internal('TRANSACTION_LIST_FAILED', error.message);

  const owned = new Set(ids);
  const items = ((data ?? []) as unknown as RawTransaction[]).map((row) => toView(row, owned));

  return paginated(items, opts.page, opts.pageSize, count ?? 0);
}

export async function getTransaction(userId: string, transactionId: string): Promise<TransactionView> {
  const { data, error } = await db.from('transactions').select(TXN_SELECT).eq('id', transactionId).maybeSingle();

  if (error) throw ApiError.internal('TRANSACTION_LOOKUP_FAILED', error.message);
  if (!data) throw ApiError.notFound('TRANSACTION_NOT_FOUND');

  const raw = data as unknown as RawTransaction;
  const owned = new Set(await ownedAccountIds(userId));

  const isParty =
    (raw.sender_account_id && owned.has(raw.sender_account_id)) ||
    (raw.receiver_account_id && owned.has(raw.receiver_account_id));

  if (!isParty) throw ApiError.forbidden('TRANSACTION_FORBIDDEN', 'You are not a party to this transaction.');

  return toView(raw, owned);
}

/** Admin variant: no ownership filter, direction is reported as NONE. */
export async function adminListTransactions(opts: ListTransactionsOptions): Promise<Paginated<TransactionView>> {
  const [from, to] = range(opts.page, opts.pageSize);

  let query = db
    .from('transactions')
    .select(TXN_SELECT, { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, to);

  if (opts.type) query = query.eq('transaction_type', opts.type);
  if (opts.status) query = query.eq('status', opts.status);
  if (opts.from) query = query.gte('created_at', opts.from);
  if (opts.to) query = query.lte('created_at', opts.to);
  const term = opts.search ? safeLike(opts.search) : '';
  if (term) {
    query = query.or(`transaction_reference.ilike.*${term}*,description.ilike.*${term}*`);
  }

  const { data, error, count } = await query;
  if (error) throw ApiError.internal('TRANSACTION_LIST_FAILED', error.message);

  const items = ((data ?? []) as unknown as RawTransaction[]).map((row) => toView(row, new Set()));
  return paginated(items, opts.page, opts.pageSize, count ?? 0);
}
