import type { Request, Response } from 'express';
import { ApiError } from '../utils/ApiError';
import { ok } from '../utils/http';
import * as notificationService from '../services/notification.service';

export async function list(req: Request, res: Response) {
  if (!req.auth) throw ApiError.unauthorized();
  const { page, pageSize, unreadOnly } = req.query as unknown as {
    page: number;
    pageSize: number;
    unreadOnly?: boolean;
  };
  return ok(res, await notificationService.listNotifications(req.auth.userId, { page, pageSize, unreadOnly }));
}

export async function markRead(req: Request, res: Response) {
  if (!req.auth) throw ApiError.unauthorized();
  return ok(res, await notificationService.markRead(req.auth.userId, req.params.id as string));
}

export async function markAllRead(req: Request, res: Response) {
  if (!req.auth) throw ApiError.unauthorized();
  return ok(res, { updated: await notificationService.markAllRead(req.auth.userId) });
}
