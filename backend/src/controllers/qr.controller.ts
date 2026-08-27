import type { Request, Response } from 'express';
import { ApiError } from '../utils/ApiError';
import { created, ok } from '../utils/http';
import { clientIp } from '../services/audit.service';
import * as qrService from '../services/qr.service';

export async function generate(req: Request, res: Response) {
  if (!req.auth) throw ApiError.unauthorized();

  const body = req.body as {
    accountId: string;
    amount?: number | null;
    reference?: string | null;
    expiresInSeconds?: number | null;
  };

  const result = await qrService.generateUserQr({
    userId: req.auth.userId,
    accountId: body.accountId,
    amount: body.amount ?? null,
    reference: body.reference ?? null,
    expiresInSeconds: body.expiresInSeconds ?? null,
    ip: clientIp(req),
  });

  return created(res, result);
}

export async function validate(req: Request, res: Response) {
  if (!req.auth) throw ApiError.unauthorized();
  const { qrPayload } = req.body as { qrPayload: string };
  return ok(res, await qrService.validateQr(qrPayload, req.auth.userId));
}
