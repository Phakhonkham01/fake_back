import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { validate } from '../middleware/validate';
import { requireAuth } from '../middleware/auth';
import { loginLimiter, pinLimiter, registerLimiter } from '../middleware/rateLimit';
import {
  changePinSchema,
  loginSchema,
  refreshSchema,
  registerSchema,
  verifyPinSchema,
} from '../validators/auth.validators';
import * as controller from '../controllers/auth.controller';

export const authRoutes = Router();

authRoutes.post('/register', registerLimiter, validate(registerSchema), asyncHandler(controller.register));
authRoutes.post('/login', loginLimiter, validate(loginSchema), asyncHandler(controller.login));
authRoutes.post('/refresh', validate(refreshSchema), asyncHandler(controller.refresh));
authRoutes.post('/logout', requireAuth, asyncHandler(controller.logout));
authRoutes.get('/me', requireAuth, asyncHandler(controller.me));
authRoutes.post(
  '/verify-pin',
  requireAuth,
  pinLimiter,
  validate(verifyPinSchema),
  asyncHandler(controller.verifyPin),
);
authRoutes.post(
  '/change-pin',
  requireAuth,
  pinLimiter,
  validate(changePinSchema),
  asyncHandler(controller.changePin),
);
