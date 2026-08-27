import type { Request, Response } from 'express';
import { ok } from '../utils/http';
import * as adminService from '../services/admin.service';
import * as transferService from '../services/transfer.service';

export async function dashboard(_req: Request, res: Response) {
  return ok(res, await adminService.dashboard());
}

export async function users(req: Request, res: Response) {
  return ok(res, await adminService.listUsers(req.query as never));
}

export async function accounts(req: Request, res: Response) {
  return ok(res, await adminService.listAccounts(req.query as never));
}

export async function transactions(req: Request, res: Response) {
  return ok(res, await transferService.adminListTransactions(req.query as never));
}

export async function merchants(req: Request, res: Response) {
  return ok(res, await adminService.listMerchants(req.query as never));
}

export async function payments(req: Request, res: Response) {
  return ok(res, await adminService.listPayments(req.query as never));
}

export async function webhookLogs(req: Request, res: Response) {
  return ok(res, await adminService.listWebhookLogs(req.query as never));
}

export async function auditLogs(req: Request, res: Response) {
  return ok(res, await adminService.listAuditLogs(req.query as never));
}
