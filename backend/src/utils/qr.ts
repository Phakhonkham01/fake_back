import { env } from '../config/env';
import { ApiError } from './ApiError';
import { signPayload, timingSafeEqual } from './crypto';

export const QR_VERSION = '1.0';

export interface BankTransferQr {
  type: 'BANK_TRANSFER';
  version: string;
  receiverAccount: string;
  receiverName?: string;
  amount?: number | null;
  currency: 'LAK';
  reference: string;
  expiresAt?: string | null;
  sig?: string;
}

export interface MerchantPaymentQr {
  type: 'MERCHANT_PAYMENT';
  version: string;
  merchantCode: string;
  merchantName: string;
  paymentReference: string;
  orderId?: string | null;
  amount: number;
  currency: 'LAK';
  description?: string | null;
  expiresAt: string;
  sig?: string;
}

export type QrPayload = BankTransferQr | MerchantPaymentQr;

/**
 * Canonical string used for signing: sorted keys, `sig` excluded. Signing the
 * payload means a scanner (and our own /qr/validate) can detect a QR whose
 * amount or account number was tampered with.
 */
function canonical(payload: QrPayload): string {
  const clone: Record<string, unknown> = { ...payload };
  delete clone.sig;
  return JSON.stringify(
    Object.keys(clone)
      .sort()
      .reduce<Record<string, unknown>>((acc, k) => {
        acc[k] = clone[k];
        return acc;
      }, {}),
  );
}

export function signQr<T extends QrPayload>(payload: T): T {
  const sig = signPayload(env.QR_SIGNING_SECRET, QR_VERSION, canonical(payload));
  return { ...payload, sig };
}

export function encodeQr(payload: QrPayload): string {
  return JSON.stringify(signQr(payload));
}

/** Parses and signature-verifies a scanned QR string. */
export function decodeQr(raw: string): QrPayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.trim());
  } catch {
    throw ApiError.badRequest('QR_MALFORMED', 'This QR code is not a LaoBank payload.');
  }

  if (typeof parsed !== 'object' || parsed === null) {
    throw ApiError.badRequest('QR_MALFORMED', 'This QR code is not a LaoBank payload.');
  }

  const payload = parsed as QrPayload;
  if (payload.type !== 'BANK_TRANSFER' && payload.type !== 'MERCHANT_PAYMENT') {
    throw ApiError.badRequest('QR_UNSUPPORTED_TYPE', 'Unsupported QR type.');
  }
  if (payload.version !== QR_VERSION) {
    throw ApiError.badRequest('QR_VERSION_UNSUPPORTED', `Unsupported QR version: ${payload.version}`);
  }
  if (!payload.sig) {
    throw ApiError.badRequest('QR_UNSIGNED', 'This QR code is missing its signature.');
  }

  const expected = signPayload(env.QR_SIGNING_SECRET, QR_VERSION, canonical(payload));
  if (!timingSafeEqual(expected, payload.sig)) {
    throw ApiError.badRequest('QR_SIGNATURE_INVALID', 'This QR code failed signature verification.');
  }

  if (payload.expiresAt && new Date(payload.expiresAt).getTime() <= Date.now()) {
    throw new ApiError(410, 'QR_EXPIRED', 'This QR code has expired.');
  }

  return payload;
}
