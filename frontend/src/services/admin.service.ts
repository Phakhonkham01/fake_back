import { api, unwrap } from './apiClient';
import type {
  AdminAccountRow,
  AdminDashboard,
  AdminMerchantRow,
  AdminPaymentRow,
  AdminUserRow,
  Paginated,
  Transaction,
  WebhookLog,
} from '../types';

interface BaseQuery {
  page?: number;
  pageSize?: number;
  search?: string;
}

export interface AuditRow {
  id: string;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  metadata: Record<string, unknown>;
  ip_address: string | null;
  created_at: string;
  profiles: { full_name: string; email: string; role: string } | null;
}

export const adminApi = {
  dashboard: () => unwrap<AdminDashboard>(api.get('/admin/dashboard')),

  users: (params: BaseQuery & { role?: string } = {}) =>
    unwrap<Paginated<AdminUserRow>>(api.get('/admin/users', { params })),

  accounts: (params: BaseQuery & { status?: string } = {}) =>
    unwrap<Paginated<AdminAccountRow>>(api.get('/admin/accounts', { params })),

  transactions: (params: BaseQuery & { type?: string; status?: string } = {}) =>
    unwrap<Paginated<Transaction>>(api.get('/admin/transactions', { params })),

  merchants: (params: BaseQuery & { status?: string } = {}) =>
    unwrap<Paginated<AdminMerchantRow>>(api.get('/admin/merchants', { params })),

  payments: (params: BaseQuery & { status?: string } = {}) =>
    unwrap<Paginated<AdminPaymentRow>>(api.get('/admin/payments', { params })),

  webhookLogs: (params: BaseQuery & { status?: string } = {}) =>
    unwrap<Paginated<WebhookLog>>(api.get('/admin/webhook-logs', { params })),

  auditLogs: (params: BaseQuery & { action?: string } = {}) =>
    unwrap<Paginated<AuditRow>>(api.get('/admin/audit-logs', { params })),
};
