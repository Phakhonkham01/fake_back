import { api, unwrap } from './apiClient';
import type {
  AccountLookup,
  AccountsResponse,
  BankAccount,
  NotificationList,
  Paginated,
  QrPayResult,
  QrValidation,
  Transaction,
  TransferResult,
} from '../types';

export const accountsApi = {
  list: () => unwrap<AccountsResponse>(api.get('/accounts')),
  get: (id: string) => unwrap<BankAccount>(api.get(`/accounts/${id}`)),
  create: (accountName: string) => unwrap<BankAccount>(api.post('/accounts', { accountName })),
  lookup: (accountNumber: string) =>
    unwrap<AccountLookup>(api.get(`/accounts/number/${encodeURIComponent(accountNumber)}`)),
};

export interface AccountTransferPayload {
  senderAccountId: string;
  receiverAccountNumber: string;
  amount: number;
  description?: string;
  pin: string;
  idempotencyKey: string;
}

export interface QrPayPayload {
  senderAccountId: string;
  qrPayload: string;
  amount?: number;
  description?: string;
  pin: string;
  idempotencyKey: string;
}

export interface TransactionQuery {
  page?: number;
  pageSize?: number;
  accountId?: string;
  type?: string;
  status?: string;
  direction?: 'IN' | 'OUT';
  search?: string;
}

export const transfersApi = {
  byAccountNumber: (payload: AccountTransferPayload) =>
    unwrap<{ transaction: TransferResult }>(api.post('/transfers/account', payload)),

  byQr: (payload: QrPayPayload) => unwrap<QrPayResult>(api.post('/transfers/qr', payload)),

  transactions: (query: TransactionQuery = {}) =>
    unwrap<Paginated<Transaction>>(api.get('/transactions', { params: query })),

  transaction: (id: string) => unwrap<Transaction>(api.get(`/transactions/${id}`)),
};

export interface GenerateQrPayload {
  accountId: string;
  amount?: number | null;
  reference?: string | null;
  expiresInSeconds?: number | null;
}

export const qrApi = {
  generate: (payload: GenerateQrPayload) =>
    unwrap<{ payload: string; decoded: Record<string, unknown> }>(api.post('/qr/generate', payload)),

  validate: (qrPayload: string) => unwrap<QrValidation>(api.post('/qr/validate', { qrPayload })),
};

export const notificationsApi = {
  list: (params: { page?: number; pageSize?: number; unreadOnly?: boolean } = {}) =>
    unwrap<NotificationList>(api.get('/notifications', { params })),

  markRead: (id: string) => unwrap<unknown>(api.post(`/notifications/${id}/read`)),

  markAllRead: () => unwrap<{ updated: number }>(api.post('/notifications/read-all')),
};
