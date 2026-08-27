export type UserRole = 'USER' | 'MERCHANT' | 'ADMIN';
export type AccountStatus = 'ACTIVE' | 'FROZEN' | 'CLOSED';
export type TransactionType = 'ACCOUNT_TRANSFER' | 'QR_TRANSFER' | 'MERCHANT_PAYMENT';
export type TransactionStatus = 'PENDING' | 'PROCESSING' | 'SUCCESS' | 'FAILED' | 'CANCELLED';
export type PaymentStatus = 'PENDING' | 'PROCESSING' | 'SUCCESS' | 'FAILED' | 'CANCELLED' | 'EXPIRED';
export type WebhookStatus = 'PENDING' | 'SUCCESS' | 'FAILED';
export type NotificationType =
  | 'TRANSFER_IN'
  | 'TRANSFER_OUT'
  | 'PAYMENT_RECEIVED'
  | 'PAYMENT_SENT'
  | 'SYSTEM';

export interface Profile {
  id: string;
  full_name: string;
  phone: string;
  email: string;
  national_id: string;
  role: UserRole;
  created_at: string;
  updated_at: string;
}

export interface Session {
  accessToken: string;
  refreshToken: string;
  expiresAt: number | null;
  tokenType: string;
}

export interface BankAccount {
  id: string;
  account_number: string;
  account_name: string;
  currency: 'LAK';
  balance: number;
  status: AccountStatus;
  is_primary: boolean;
  created_at: string;
  updated_at: string;
}

export interface AccountsResponse {
  accounts: BankAccount[];
  totalBalance: number;
}

export interface AccountLookup {
  account_number: string;
  account_name: string;
  holder_name: string;
  currency: 'LAK';
  status: AccountStatus;
  is_own: boolean;
}

export interface TransactionLeg {
  account_id: string | null;
  account_number: string | null;
  account_name: string | null;
  holder_name: string | null;
}

export interface Transaction {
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
  sender: TransactionLeg;
  receiver: TransactionLeg;
}

export interface TransferResult {
  id: string;
  transaction_reference: string;
  amount: number | string;
  currency: 'LAK';
  transaction_type: TransactionType;
  status: TransactionStatus;
  description: string | null;
  created_at: string;
  completed_at: string | null;
  idempotent_replay?: boolean;
  sender: {
    account_id: string;
    account_number: string;
    account_name: string;
    holder_name: string | null;
    balance_after: number | string;
  };
  receiver: {
    account_id: string;
    account_number: string;
    account_name: string;
    holder_name: string | null;
  };
}

export interface Notification {
  id: string;
  title: string;
  message: string;
  type: NotificationType;
  metadata: Record<string, unknown>;
  is_read: boolean;
  created_at: string;
}

export interface Paginated<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface NotificationList extends Paginated<Notification> {
  unreadCount: number;
}

export interface Merchant {
  id: string;
  merchant_name: string;
  merchant_code: string;
  callback_url: string | null;
  api_key_prefix: string;
  webhook_secret: string;
  settlement_account_id: string | null;
  settlement_account_number?: string | null;
  status: 'ACTIVE' | 'SUSPENDED';
  created_at: string;
  updated_at: string;
}

export interface MerchantStats {
  total_requests: number;
  pending: number;
  paid: number;
  expired: number;
  cancelled: number;
  total_collected: number;
}

export interface PaymentRequest {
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

export interface WebhookLog {
  id: string;
  merchant_id: string;
  payment_request_id: string | null;
  event_type: string;
  callback_url: string;
  request_payload: Record<string, unknown>;
  response_status: number | null;
  response_body: string | null;
  status: WebhookStatus;
  retry_count: number;
  error_message: string | null;
  created_at: string;
  merchants?: { merchant_name: string; merchant_code: string };
}

export interface QrValidation {
  type: 'BANK_TRANSFER' | 'MERCHANT_PAYMENT';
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
  merchant?: { merchant_code: string; merchant_name: string };
  payment?: PaymentRequest;
}

export interface QrPayResult {
  kind: 'BANK_TRANSFER' | 'MERCHANT_PAYMENT';
  transaction: TransferResult;
  payment?: PaymentRequest;
  webhookQueued?: boolean;
}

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

export interface AdminDashboard {
  stats: AdminStats;
  recentTransactions: {
    id: string;
    transaction_reference: string;
    amount: number | string;
    transaction_type: TransactionType;
    status: TransactionStatus;
    created_at: string;
  }[];
  recentAudit: {
    id: string;
    action: string;
    entity_type: string | null;
    entity_id: string | null;
    created_at: string;
    ip_address: string | null;
    profiles: { full_name: string; email: string } | null;
  }[];
}

export interface AdminUserRow extends Profile {
  account_count: number;
  total_balance: number;
  bank_accounts: { id: string; account_number: string; balance: number | string; status: AccountStatus }[];
}

export interface AdminAccountRow extends BankAccount {
  user_id: string;
  profiles: { full_name: string; email: string; role: UserRole } | null;
}

export interface AdminMerchantRow {
  id: string;
  merchant_name: string;
  merchant_code: string;
  callback_url: string | null;
  api_key_prefix: string;
  status: 'ACTIVE' | 'SUSPENDED';
  created_at: string;
  profiles: { full_name: string; email: string } | null;
}

export interface AdminPaymentRow {
  id: string;
  payment_reference: string;
  amount: number;
  currency: 'LAK';
  description: string | null;
  order_id: string | null;
  status: PaymentStatus;
  expires_at: string;
  paid_at: string | null;
  created_at: string;
  merchants: { merchant_name: string; merchant_code: string } | null;
  transactions: { transaction_reference: string } | null;
}
