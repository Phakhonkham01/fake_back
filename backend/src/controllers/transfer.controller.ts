import type { Request, Response } from 'express';
import { ApiError } from '../utils/ApiError';
import { created, ok } from '../utils/http';
import { clientIp } from '../services/audit.service';
import * as transferService from '../services/transfer.service';
import * as qrService from '../services/qr.service';

export async function accountTransfer(req: Request, res: Response) {
  if (!req.auth) throw ApiError.unauthorized();

  const body = req.body as {
    senderAccountId: string;
    receiverAccountNumber: string;
    amount: number;
    description?: string;
    pin: string;
    idempotencyKey?: string;
  };

  const result = await transferService.transfer({
    userId: req.auth.userId,
    senderAccountId: body.senderAccountId,
    receiverAccountNumber: body.receiverAccountNumber,
    amount: body.amount,
    description: body.description,
    pin: body.pin,
    idempotencyKey: body.idempotencyKey ?? req.header('idempotency-key') ?? undefined,
    transactionType: 'ACCOUNT_TRANSFER',
    ip: clientIp(req),
  });

  return created(res, { transaction: result });
}

/** Pays any scanned QR: user-to-user transfer or merchant payment request. */
export async function qrTransfer(req: Request, res: Response) {
  if (!req.auth) throw ApiError.unauthorized();

  const body = req.body as {
    senderAccountId: string;
    qrPayload: string;
    amount?: number;
    description?: string;
    pin: string;
    idempotencyKey?: string;
  };

  const result = await qrService.payQr({
    userId: req.auth.userId,
    senderAccountId: body.senderAccountId,
    qrPayload: body.qrPayload,
    amount: body.amount ?? null,
    description: body.description ?? null,
    pin: body.pin,
    idempotencyKey: body.idempotencyKey ?? req.header('idempotency-key') ?? null,
    ip: clientIp(req),
  });

  return created(res, result);
}

export async function listTransactions(req: Request, res: Response) {
  if (!req.auth) throw ApiError.unauthorized();
  const query = req.query as unknown as transferService.ListTransactionsOptions;
  return ok(res, await transferService.listTransactions(req.auth.userId, query));
}

export async function getTransaction(req: Request, res: Response) {
  if (!req.auth) throw ApiError.unauthorized();
  return ok(res, await transferService.getTransaction(req.auth.userId, req.params.id as string));
}
