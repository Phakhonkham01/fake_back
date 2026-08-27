export type UserRole = 'USER' | 'MERCHANT' | 'ADMIN';
export type AccountStatus = 'ACTIVE' | 'FROZEN' | 'CLOSED';
export type TransactionType = 'ACCOUNT_TRANSFER' | 'QR_TRANSFER' | 'MERCHANT_PAYMENT';
export type TransactionStatus = 'PENDING' | 'PROCESSING' | 'SUCCESS' | 'FAILED' | 'CANCELLED';
export type PaymentStatus = 'PENDING' | 'PROCESSING' | 'SUCCESS' | 'FAILED' | 'CANCELLED' | 'EXPIRED';
export type MerchantStatus = 'ACTIVE' | 'SUSPENDED';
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
  pin_hash: string;
  created_at: string;
  updated_at: string;
}

export type PublicProfile = Omit<Profile, 'pin_hash'>;

export interface BankAccount {
  id: string;
  user_id: string;
  account_number: string;
  account_name: string;
  currency: 'LAK';
  balance: number | string;
  status: AccountStatus;
  is_primary: boolean;
  created_at: string;
  updated_at: string;
}

export interface Transaction {
  id: string;
  transaction_reference: string;
  sender_account_id: string | null;
  receiver_account_id: string | null;
  amount: number | string;
  currency: 'LAK';
  transaction_type: TransactionType;
  status: TransactionStatus;
  description: string | null;
  payment_request_id: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface Merchant {
  id: string;
  user_id: string;
  merchant_name: string;
  merchant_code: string;
  callback_url: string | null;
  api_key_hash: string;
  api_key_prefix: string;
  webhook_secret: string;
  settlement_account_id: string | null;
  status: MerchantStatus;
  created_at: string;
  updated_at: string;
}

export interface PaymentRequest {
  id: string;
  payment_reference: string;
  merchant_id: string;
  amount: number | string;
  currency: 'LAK';
  description: string | null;
  order_id: string | null;
  qr_payload: string;
  status: PaymentStatus;
  transaction_id: string | null;
  paid_by_user_id: string | null;
  expires_at: string;
  paid_at: string | null;
  created_at: string;
}

export interface WebhookLog {
  id: string;
  merchant_id: string;
  payment_request_id: string | null;
  event_type: string;
  callback_url: string;
  request_payload: unknown;
  response_status: number | null;
  response_body: string | null;
  status: WebhookStatus;
  retry_count: number;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

export interface Notification {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: NotificationType;
  metadata: Record<string, unknown>;
  is_read: boolean;
  created_at: string;
}

/** Result shape returned by the transfer_funds SQL function. */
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
  payment_request_id: string | null;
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

export interface AuthContext {
  userId: string;
  email: string;
  role: UserRole;
  profile: PublicProfile;
  accessToken: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthContext;
      merchant?: Merchant;
      requestId?: string;
    }
  }
}
