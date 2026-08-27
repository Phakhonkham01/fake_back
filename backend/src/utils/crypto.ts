import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

const PIN_SALT_ROUNDS = 10;

/** PINs are bcrypt-hashed; the plaintext PIN is never persisted or logged. */
export async function hashPin(pin: string): Promise<string> {
  return bcrypt.hash(pin, PIN_SALT_ROUNDS);
}

export async function verifyPin(pin: string, hash: string): Promise<boolean> {
  if (!hash) return false;
  return bcrypt.compare(pin, hash);
}

/** Merchant API key: `lbk_<prefix>_<secret>`. Only the SHA-256 is stored. */
export function generateApiKey(): { apiKey: string; hash: string; prefix: string } {
  const prefix = crypto.randomBytes(4).toString('hex');
  const secret = crypto.randomBytes(24).toString('base64url');
  const apiKey = `lbk_${prefix}_${secret}`;
  return { apiKey, hash: sha256(apiKey), prefix };
}

export function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function randomSecret(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

/** HMAC-SHA256 over `${timestamp}.${body}` - the webhook signature scheme. */
export function signPayload(secret: string, timestamp: string, body: string): string {
  return crypto.createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
}

export function timingSafeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}
