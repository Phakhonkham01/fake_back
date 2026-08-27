import rateLimit, { type Options } from 'express-rate-limit';
import type { Request } from 'express';
import { env } from '../config/env';

function base(windowMs: number, max: number, code: string, message: string): Partial<Options> {
  return {
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({ success: false, error: { code, message } });
    },
  };
}

export const globalLimiter = rateLimit(
  base(
    env.RATE_LIMIT_GLOBAL_WINDOW_MS,
    env.RATE_LIMIT_GLOBAL_MAX,
    'RATE_LIMITED',
    'Too many requests. Please slow down.',
  ),
);

/** Login attempts are limited per IP + submitted email. */
export const loginLimiter = rateLimit({
  ...base(
    env.RATE_LIMIT_LOGIN_WINDOW_MS,
    env.RATE_LIMIT_LOGIN_MAX,
    'LOGIN_RATE_LIMITED',
    'Too many login attempts. Try again later.',
  ),
  keyGenerator: (req: Request) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.toLowerCase() : 'unknown';
    return `${req.ip}:${email}`;
  },
});

/**
 * PIN checks are limited per authenticated user (falls back to IP).
 *
 * Only a 401 counts against the quota - that is the wrong-PIN response. A
 * business rejection such as INSUFFICIENT_BALANCE (422) or a server error must
 * not consume PIN attempts, or a user who mistypes an amount five times gets
 * locked out despite entering the correct PIN every time.
 */
export const pinLimiter = rateLimit({
  ...base(
    env.RATE_LIMIT_PIN_WINDOW_MS,
    env.RATE_LIMIT_PIN_MAX,
    'PIN_RATE_LIMITED',
    'Too many PIN attempts. Please wait before trying again.',
  ),
  keyGenerator: (req: Request) => req.auth?.userId ?? req.ip ?? 'unknown',
  skipSuccessfulRequests: true,
  requestWasSuccessful: (_req, res) => res.statusCode !== 401,
});

export const registerLimiter = rateLimit(
  base(60 * 60 * 1000, 20, 'REGISTER_RATE_LIMITED', 'Too many registrations from this address.'),
);
