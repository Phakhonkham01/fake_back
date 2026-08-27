import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../middleware/asyncHandler';
import { validate } from '../middleware/validate';
import { requireAuth } from '../middleware/auth';
import * as controller from '../controllers/notification.controller';

const querySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  unreadOnly: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((v) => v === true || v === 'true')
    .optional(),
});

export const notificationRoutes = Router();

notificationRoutes.use(requireAuth);
notificationRoutes.get('/', validate(querySchema, 'query'), asyncHandler(controller.list));
notificationRoutes.post('/read-all', asyncHandler(controller.markAllRead));
notificationRoutes.post('/:id/read', asyncHandler(controller.markRead));
