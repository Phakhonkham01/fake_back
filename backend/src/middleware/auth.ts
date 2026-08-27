import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { auth as anonClient, db } from '../config/supabase';
import { ApiError } from '../utils/ApiError';
import type { Profile, UserRole } from '../types';

function bearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.toLowerCase().startsWith('bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

/**
 * Validates the Supabase access token and loads the caller's profile.
 * Everything downstream reads `req.auth` instead of trusting client input.
 */
export const requireAuth: RequestHandler = async (req: Request, _res: Response, next: NextFunction) => {
  try {
    const token = bearer(req);
    if (!token) throw ApiError.unauthorized('MISSING_TOKEN', 'Authorization bearer token is required.');

    const { data, error } = await anonClient.auth.getUser(token);
    if (error || !data.user) {
      throw ApiError.unauthorized('INVALID_TOKEN', 'Session is invalid or has expired.');
    }

    const { data: profile, error: profileError } = await db
      .from('profiles')
      .select('*')
      .eq('id', data.user.id)
      .maybeSingle<Profile>();

    if (profileError) throw ApiError.internal('PROFILE_LOOKUP_FAILED', profileError.message);
    if (!profile) throw ApiError.unauthorized('PROFILE_MISSING', 'No profile exists for this account.');

    const { pin_hash: _pinHash, ...publicProfile } = profile;

    req.auth = {
      userId: profile.id,
      email: profile.email,
      role: profile.role,
      profile: publicProfile,
      accessToken: token,
    };

    next();
  } catch (error) {
    next(error);
  }
};

/** Role gate. Use after requireAuth. */
export function requireRole(...roles: UserRole[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth) {
      next(ApiError.unauthorized());
      return;
    }
    if (!roles.includes(req.auth.role)) {
      next(ApiError.forbidden('ROLE_NOT_ALLOWED', `This endpoint requires role: ${roles.join(' or ')}.`));
      return;
    }
    next();
  };
}
