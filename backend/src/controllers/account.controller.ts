import type { Request, Response } from 'express';
import { ApiError } from '../utils/ApiError';
import { created, ok } from '../utils/http';
import { clientIp } from '../services/audit.service';
import * as accountService from '../services/account.service';

export async function list(req: Request, res: Response) {
  if (!req.auth) throw ApiError.unauthorized();
  return ok(res, await accountService.listAccounts(req.auth.userId));
}

export async function getOne(req: Request, res: Response) {
  if (!req.auth) throw ApiError.unauthorized();
  return ok(res, await accountService.getAccount(req.auth.userId, req.params.id as string));
}

export async function create(req: Request, res: Response) {
  if (!req.auth) throw ApiError.unauthorized();
  const { accountName } = req.body as { accountName: string };
  return created(res, await accountService.createAccount(req.auth.userId, accountName, clientIp(req)));
}

export async function lookup(req: Request, res: Response) {
  if (!req.auth) throw ApiError.unauthorized();
  const number = req.params.accountNumber as string;
  return ok(res, await accountService.lookupByNumber(number, req.auth.userId));
}
