import type { Request, Response } from 'express';
import { ApiError } from '../utils/ApiError';
import { created, ok } from '../utils/http';
import { db } from '../config/supabase';
import { clientIp } from '../services/audit.service';
import * as merchantService from '../services/merchant.service';
import * as webhookService from '../services/webhook.service';
import { sendTestWebhook } from '../services/qr.service';
import type { BankAccount, Merchant } from '../types';

function requireMerchant(req: Request): Merchant {
  if (!req.merchant) throw ApiError.forbidden('MERCHANT_REQUIRED');
  return req.merchant;
}

export async function createProfile(req: Request, res: Response) {
  if (!req.auth) throw ApiError.unauthorized();
  const body = req.body as { merchantName: string; callbackUrl?: string | null };

  const result = await merchantService.createMerchantProfile({
    userId: req.auth.userId,
    merchantName: body.merchantName,
    callbackUrl: body.callbackUrl ?? null,
    ip: clientIp(req),
  });

  // The plaintext API key is shown exactly once, here.
  return created(res, result);
}

export async function profile(req: Request, res: Response) {
  const merchant = requireMerchant(req);

  let settlementNumber: string | null = null;
  if (merchant.settlement_account_id) {
    const { data } = await db
      .from('bank_accounts')
      .select('account_number')
      .eq('id', merchant.settlement_account_id)
      .maybeSingle<Pick<BankAccount, 'account_number'>>();
    settlementNumber = data?.account_number ?? null;
  }

  return ok(res, {
    merchant: merchantService.toMerchantView(merchant, settlementNumber),
    stats: await merchantService.merchantStats(merchant.id),
  });
}

export async function createPaymentRequest(req: Request, res: Response) {
  const merchant = requireMerchant(req);
  const body = req.body as {
    amount: number;
    description?: string | null;
    orderId?: string | null;
    expiresInSeconds?: number;
  };

  const payment = await merchantService.createPaymentRequest({
    merchant,
    amount: body.amount,
    description: body.description ?? null,
    orderId: body.orderId ?? null,
    expiresInSeconds: body.expiresInSeconds,
    ip: clientIp(req),
  });

  return created(res, { payment });
}

export async function listPaymentRequests(req: Request, res: Response) {
  const merchant = requireMerchant(req);
  const query = req.query as unknown as { page: number; pageSize: number; status?: never; search?: string };
  return ok(res, await merchantService.listPaymentRequests(merchant.id, query));
}

export async function getPaymentRequest(req: Request, res: Response) {
  const merchant = requireMerchant(req);
  return ok(res, {
    payment: await merchantService.getPaymentRequest(merchant.id, req.params.id as string),
  });
}

export async function cancelPaymentRequest(req: Request, res: Response) {
  const merchant = requireMerchant(req);
  return ok(res, {
    payment: await merchantService.cancelPaymentRequest(merchant, req.params.id as string, clientIp(req)),
  });
}

export async function updateCallbackUrl(req: Request, res: Response) {
  const merchant = requireMerchant(req);
  const { callbackUrl } = req.body as { callbackUrl: string | null };
  return ok(res, {
    merchant: await merchantService.updateCallbackUrl(merchant.id, merchant.user_id, callbackUrl, clientIp(req)),
  });
}

export async function setSettlementAccount(req: Request, res: Response) {
  const merchant = requireMerchant(req);
  const { accountId } = req.body as { accountId: string };
  return ok(res, { merchant: await merchantService.setSettlementAccount(merchant, accountId, clientIp(req)) });
}

export async function rotateApiKey(req: Request, res: Response) {
  const merchant = requireMerchant(req);
  return ok(res, await merchantService.rotateApiKey(merchant.id, merchant.user_id, clientIp(req)));
}

export async function listWebhookLogs(req: Request, res: Response) {
  const merchant = requireMerchant(req);
  const query = req.query as unknown as { page: number; pageSize: number; status?: never };
  return ok(res, await merchantService.listWebhookLogs(merchant.id, query));
}

export async function retryWebhook(req: Request, res: Response) {
  const merchant = requireMerchant(req);
  return ok(res, await webhookService.retryFromLog(merchant.id, req.params.id as string));
}

export async function testWebhook(req: Request, res: Response) {
  const merchant = requireMerchant(req);
  await sendTestWebhook(merchant);
  return ok(res, { queued: true, callbackUrl: merchant.callback_url });
}
