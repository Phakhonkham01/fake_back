import { db } from '../config/supabase';
import { env } from '../config/env';
import { ApiError, fromDbError } from '../utils/ApiError';
import { toAmount } from '../utils/money';
import type { BankAccount } from '../types';
import { recordAudit } from './audit.service';

export interface AccountView {
  id: string;
  account_number: string;
  account_name: string;
  currency: 'LAK';
  balance: number;
  status: BankAccount['status'];
  is_primary: boolean;
  created_at: string;
  updated_at: string;
}

export function toView(account: BankAccount): AccountView {
  return {
    id: account.id,
    account_number: account.account_number,
    account_name: account.account_name,
    currency: account.currency,
    balance: toAmount(account.balance),
    status: account.status,
    is_primary: account.is_primary,
    created_at: account.created_at,
    updated_at: account.updated_at,
  };
}

export async function listAccounts(userId: string): Promise<{ accounts: AccountView[]; totalBalance: number }> {
  const { data, error } = await db
    .from('bank_accounts')
    .select('*')
    .eq('user_id', userId)
    .order('is_primary', { ascending: false })
    .order('created_at', { ascending: true });

  if (error) throw ApiError.internal('ACCOUNT_LIST_FAILED', error.message);

  const accounts = ((data ?? []) as BankAccount[]).map(toView);
  const totalBalance = accounts
    .filter((a) => a.status === 'ACTIVE')
    .reduce((sum, a) => sum + a.balance, 0);

  return { accounts, totalBalance: Math.round(totalBalance * 100) / 100 };
}

export async function getAccount(userId: string, accountId: string): Promise<AccountView> {
  const { data, error } = await db
    .from('bank_accounts')
    .select('*')
    .eq('id', accountId)
    .maybeSingle<BankAccount>();

  if (error) throw ApiError.internal('ACCOUNT_LOOKUP_FAILED', error.message);
  if (!data) throw ApiError.notFound('ACCOUNT_NOT_FOUND', 'That account does not exist.');
  if (data.user_id !== userId) throw ApiError.forbidden('ACCOUNT_FORBIDDEN', 'That account does not belong to you.');

  return toView(data);
}

export async function createAccount(
  userId: string,
  accountName: string,
  ip: string,
): Promise<AccountView> {
  const { count, error: countError } = await db
    .from('bank_accounts')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .neq('status', 'CLOSED');

  if (countError) throw ApiError.internal('ACCOUNT_COUNT_FAILED', countError.message);
  if ((count ?? 0) >= env.MAX_ACCOUNTS_PER_USER) {
    throw ApiError.conflict(
      'ACCOUNT_LIMIT_REACHED',
      `You can hold at most ${env.MAX_ACCOUNTS_PER_USER} accounts.`,
    );
  }

  // New secondary accounts open at zero: virtual money is only handed out once,
  // at registration, so a user cannot mint balance by opening accounts.
  const { data, error } = await db
    .rpc('create_bank_account', {
      p_user_id: userId,
      p_account_name: accountName,
      p_initial_balance: 0,
      p_is_primary: false,
    })
    .single<BankAccount>();

  if (error) throw fromDbError(error);

  await recordAudit({
    userId,
    action: 'ACCOUNT_CREATED',
    entityType: 'bank_accounts',
    entityId: data.id,
    metadata: { account_number: data.account_number, account_name: accountName },
    ip,
  });

  return toView(data);
}

export interface AccountLookup {
  account_number: string;
  account_name: string;
  holder_name: string;
  currency: 'LAK';
  status: BankAccount['status'];
  is_own: boolean;
}

/**
 * Receiver lookup for the transfer form. Returns only what a sender needs to
 * confirm they are paying the right person - never the balance or the user id.
 */
export async function lookupByNumber(accountNumber: string, requesterId: string): Promise<AccountLookup> {
  const normalized = accountNumber.trim().toUpperCase();

  const { data, error } = await db
    .from('bank_accounts')
    .select('user_id, account_number, account_name, currency, status, profiles!inner(full_name)')
    .eq('account_number', normalized)
    .maybeSingle<{
      user_id: string;
      account_number: string;
      account_name: string;
      currency: 'LAK';
      status: BankAccount['status'];
      profiles: { full_name: string } | { full_name: string }[];
    }>();

  if (error) throw ApiError.internal('ACCOUNT_LOOKUP_FAILED', error.message);
  if (!data) throw ApiError.notFound('ACCOUNT_NOT_FOUND', 'No account matches that number.');

  const profile = Array.isArray(data.profiles) ? data.profiles[0] : data.profiles;

  return {
    account_number: data.account_number,
    account_name: data.account_name,
    holder_name: profile?.full_name ?? data.account_name,
    currency: data.currency,
    status: data.status,
    is_own: data.user_id === requesterId,
  };
}

/** Resolves an account id the caller owns, or throws. Used by transfer flows. */
export async function assertOwnedActiveAccount(userId: string, accountId: string): Promise<BankAccount> {
  const { data, error } = await db
    .from('bank_accounts')
    .select('*')
    .eq('id', accountId)
    .maybeSingle<BankAccount>();

  if (error) throw ApiError.internal('ACCOUNT_LOOKUP_FAILED', error.message);
  if (!data) throw ApiError.notFound('ACCOUNT_NOT_FOUND', 'That account does not exist.');
  if (data.user_id !== userId) throw ApiError.forbidden('ACCOUNT_FORBIDDEN', 'That account does not belong to you.');
  if (data.status !== 'ACTIVE') throw ApiError.conflict('ACCOUNT_INACTIVE', 'That account is not active.');
  return data;
}
