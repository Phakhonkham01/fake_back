/** Error carrying an HTTP status and a stable machine-readable code. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message?: string, details?: unknown) {
    super(message ?? code);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  static badRequest(code: string, message?: string, details?: unknown) {
    return new ApiError(400, code, message, details);
  }
  static unauthorized(code = 'UNAUTHORIZED', message?: string) {
    return new ApiError(401, code, message);
  }
  static forbidden(code = 'FORBIDDEN', message?: string) {
    return new ApiError(403, code, message);
  }
  static notFound(code = 'NOT_FOUND', message?: string) {
    return new ApiError(404, code, message);
  }
  static conflict(code: string, message?: string) {
    return new ApiError(409, code, message);
  }
  static unprocessable(code: string, message?: string) {
    return new ApiError(422, code, message);
  }
  static tooMany(code = 'RATE_LIMITED', message?: string) {
    return new ApiError(429, code, message);
  }
  static internal(code = 'INTERNAL_ERROR', message?: string, details?: unknown) {
    return new ApiError(500, code, message, details);
  }
}

/**
 * Messages raised by the PostgreSQL money-movement functions, mapped to HTTP.
 * Keep in sync with supabase/migrations/0002_functions.sql.
 */
const DB_ERROR_MAP: Record<string, { status: number; message: string }> = {
  INVALID_AMOUNT: { status: 400, message: 'Amount must be greater than zero.' },
  INVALID_INITIAL_BALANCE: { status: 400, message: 'Initial balance cannot be negative.' },
  RECEIVER_ACCOUNT_NOT_FOUND: { status: 404, message: 'Receiver account number was not found.' },
  SENDER_ACCOUNT_NOT_FOUND: { status: 404, message: 'Sender account was not found.' },
  SENDER_ACCOUNT_FORBIDDEN: { status: 403, message: 'That sender account does not belong to you.' },
  SENDER_ACCOUNT_INACTIVE: { status: 409, message: 'The sender account is not active.' },
  RECEIVER_ACCOUNT_INACTIVE: { status: 409, message: 'The receiver account is not active.' },
  SELF_TRANSFER_NOT_ALLOWED: { status: 400, message: 'Sender and receiver must be different accounts.' },
  INSUFFICIENT_BALANCE: { status: 422, message: 'Insufficient balance for this transfer.' },
  IDEMPOTENT_REQUEST_IN_PROGRESS: { status: 409, message: 'An identical request is still being processed.' },
  PAYMENT_REQUEST_NOT_FOUND: { status: 404, message: 'Payment request was not found.' },
  PAYMENT_ALREADY_PAID: { status: 409, message: 'This payment request has already been paid.' },
  PAYMENT_NOT_PAYABLE: { status: 409, message: 'This payment request can no longer be paid.' },
  PAYMENT_EXPIRED: { status: 410, message: 'This payment request has expired.' },
  MERCHANT_NOT_FOUND: { status: 404, message: 'Merchant was not found.' },
  MERCHANT_SUSPENDED: { status: 403, message: 'This merchant is suspended.' },
  MERCHANT_SETTLEMENT_ACCOUNT_MISSING: { status: 409, message: 'The merchant has no active settlement account.' },
  ACCOUNT_NUMBER_GENERATION_FAILED: { status: 500, message: 'Could not allocate an account number.' },
  ROLE_CHANGE_FORBIDDEN: { status: 403, message: 'Role cannot be changed from the client.' },
  PIN_CHANGE_MUST_USE_API: { status: 403, message: 'PIN must be changed through the API.' },
  MERCHANT_FIELD_CHANGE_FORBIDDEN: { status: 403, message: 'That merchant field is API-managed.' },
};

/** Turns a Supabase/Postgres error into an ApiError with a useful status. */
export function fromDbError(error: { message?: string; code?: string; details?: string } | null): ApiError {
  const raw = (error?.message ?? '').trim();

  for (const [key, mapped] of Object.entries(DB_ERROR_MAP)) {
    if (raw.includes(key)) {
      return new ApiError(mapped.status, key, mapped.message);
    }
  }

  if (error?.code === '23505') {
    return ApiError.conflict('DUPLICATE', raw || 'That value already exists.');
  }
  if (error?.code === '23514' || error?.code === '23502' || error?.code === '23503') {
    return ApiError.unprocessable('CONSTRAINT_VIOLATION', raw || 'A database constraint rejected this operation.');
  }

  return ApiError.internal('DATABASE_ERROR', raw || 'Unexpected database error.', error?.details);
}
