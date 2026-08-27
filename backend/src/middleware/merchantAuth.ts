import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { db } from '../config/supabase';
import { ApiError } from '../utils/ApiError';
import { sha256 } from '../utils/crypto';
import type { Merchant } from '../types';
import { requireAuth } from './auth';

async function merchantByApiKey(apiKey: string): Promise<Merchant> {
  const { data, error } = await db
    .from('merchants')
    .select('*')
    .eq('api_key_hash', sha256(apiKey))
    .maybeSingle<Merchant>();

  if (error) throw ApiError.internal('MERCHANT_LOOKUP_FAILED', error.message);
  if (!data) throw ApiError.unauthorized('INVALID_API_KEY', 'That merchant API key is not recognised.');
  if (data.status !== 'ACTIVE') throw ApiError.forbidden('MERCHANT_SUSPENDED', 'This merchant is suspended.');
  return data;
}

export async function merchantForUser(userId: string): Promise<Merchant> {
  const { data, error } = await db
    .from('merchants')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle<Merchant>();

  if (error) throw ApiError.internal('MERCHANT_LOOKUP_FAILED', error.message);
  if (!data) {
    throw ApiError.notFound('MERCHANT_PROFILE_MISSING', 'No merchant profile exists for this account yet.');
  }
  return data;
}

/**
 * Accepts EITHER a merchant API key (`X-Api-Key`, for server-to-server use)
 * OR a logged-in MERCHANT session. Sets `req.merchant` either way.
 */
export const merchantAuth: RequestHandler = async (req: Request, res: Response, next: NextFunction) => {
  const apiKey = req.header('x-api-key');

  if (apiKey) {
    try {
      req.merchant = await merchantByApiKey(apiKey);
      next();
    } catch (error) {
      next(error);
    }
    return;
  }

  // No API key: fall back to a session, then resolve that user's merchant.
  requireAuth(req, res, (err?: unknown) => {
    if (err) {
      next(err);
      return;
    }
    if (!req.auth) {
      next(ApiError.unauthorized());
      return;
    }
    if (req.auth.role !== 'MERCHANT' && req.auth.role !== 'ADMIN') {
      next(ApiError.forbidden('ROLE_NOT_ALLOWED', 'This endpoint requires the MERCHANT role.'));
      return;
    }
    merchantForUser(req.auth.userId)
      .then((merchant) => {
        req.merchant = merchant;
        next();
      })
      .catch(next);
  });
};
