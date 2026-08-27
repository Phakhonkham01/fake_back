import type { Request, Response } from 'express';
import { ApiError } from '../utils/ApiError';
import { created, ok } from '../utils/http';
import { clientIp } from '../services/audit.service';
import * as authService from '../services/auth.service';
import type { RegisterBody, LoginBody } from '../validators/auth.validators';

export async function register(req: Request, res: Response) {
  const body = req.body as RegisterBody;
  const result = await authService.register(
    {
      fullName: body.fullName,
      phone: body.phone,
      email: body.email,
      password: body.password,
      pin: body.pin,
      nationalId: body.nationalId,
    },
    clientIp(req),
  );

  // Registration does not auto-login: the client posts to /login next, which
  // keeps a single code path for issuing sessions.
  return created(res, result);
}

export async function login(req: Request, res: Response) {
  const body = req.body as LoginBody;
  const result = await authService.login(body.email, body.password, clientIp(req));
  return ok(res, result);
}

export async function refresh(req: Request, res: Response) {
  const { refreshToken } = req.body as { refreshToken: string };
  return ok(res, await authService.refresh(refreshToken));
}

export async function logout(req: Request, res: Response) {
  if (!req.auth) throw ApiError.unauthorized();
  await authService.logout(req.auth.accessToken, req.auth.userId, clientIp(req));
  return ok(res, { loggedOut: true });
}

export async function me(req: Request, res: Response) {
  if (!req.auth) throw ApiError.unauthorized();
  return ok(res, { profile: await authService.getProfile(req.auth.userId) });
}

export async function verifyPin(req: Request, res: Response) {
  if (!req.auth) throw ApiError.unauthorized();
  const { pin } = req.body as { pin: string };
  const valid = await authService.checkPin(req.auth.userId, pin, clientIp(req));
  if (!valid) throw ApiError.unauthorized('INVALID_PIN', 'The PIN you entered is incorrect.');
  return ok(res, { valid: true });
}

export async function changePin(req: Request, res: Response) {
  if (!req.auth) throw ApiError.unauthorized();
  const { currentPin, newPin } = req.body as { currentPin: string; newPin: string };
  await authService.changePin(req.auth.userId, currentPin, newPin, clientIp(req));
  return ok(res, { changed: true });
}
