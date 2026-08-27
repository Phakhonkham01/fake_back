import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { validate } from '../middleware/validate';
import { requireAuth } from '../middleware/auth';
import { generateQrSchema, validateQrSchema } from '../validators/qr.validators';
import * as controller from '../controllers/qr.controller';

export const qrRoutes = Router();

qrRoutes.use(requireAuth);
qrRoutes.post('/generate', validate(generateQrSchema), asyncHandler(controller.generate));
qrRoutes.post('/validate', validate(validateQrSchema), asyncHandler(controller.validate));
