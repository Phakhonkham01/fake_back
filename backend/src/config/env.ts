import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const num = (fallback: number) =>
  z
    .string()
    .optional()
    .transform((v) => (v === undefined || v === '' ? fallback : Number(v)))
    .pipe(z.number().finite());

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: num(3100),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),

  SUPABASE_URL: z.string().url('SUPABASE_URL must be a valid URL'),
  SUPABASE_ANON_KEY: z.string().min(10, 'SUPABASE_ANON_KEY is required'),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(10, 'SUPABASE_SERVICE_ROLE_KEY is required'),

  INITIAL_ACCOUNT_BALANCE: num(1_000_000),
  MAX_ACCOUNTS_PER_USER: num(5),
  PAYMENT_EXPIRY_SECONDS: num(900),
  QR_SIGNING_SECRET: z.string().min(8).default('change-me-qr-signing-secret'),

  WEBHOOK_DEFAULT_SECRET: z.string().min(8).default('change-me-webhook-secret'),
  WEBHOOK_TIMEOUT_MS: num(5000),
  WEBHOOK_MAX_RETRIES: num(3),
  WEBHOOK_RETRY_BASE_DELAY_MS: num(2000),

  RATE_LIMIT_LOGIN_WINDOW_MS: num(15 * 60 * 1000),
  RATE_LIMIT_LOGIN_MAX: num(10),
  RATE_LIMIT_PIN_WINDOW_MS: num(5 * 60 * 1000),
  RATE_LIMIT_PIN_MAX: num(5),
  RATE_LIMIT_GLOBAL_WINDOW_MS: num(60 * 1000),
  RATE_LIMIT_GLOBAL_MAX: num(300),

  SEED_PASSWORD: z.string().optional(),
  SEED_PIN: z.string().optional(),
  SEED_MERCHANT_CALLBACK_URL: z.string().default('http://localhost:4100/api/webhook/payment'),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
  // eslint-disable-next-line no-console
  console.error(`\n[config] Invalid environment. Copy .env.example to .env and fill it in.\n${issues}\n`);
  process.exit(1);
}

export const env = parsed.data;

export const corsOrigins = env.CORS_ORIGIN.split(',')
  .map((o) => o.trim())
  .filter(Boolean);

export const isProd = env.NODE_ENV === 'production';
