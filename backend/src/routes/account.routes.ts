import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { validate } from '../middleware/validate';
import { requireAuth } from '../middleware/auth';
import { accountNumberParam, createAccountSchema } from '../validators/account.validators';
import * as controller from '../controllers/account.controller';

export const accountRoutes = Router();

accountRoutes.use(requireAuth);

accountRoutes.get('/', asyncHandler(controller.list));
accountRoutes.post('/', validate(createAccountSchema), asyncHandler(controller.create));
// Registered before /:id so "number" is not swallowed as an id.
accountRoutes.get(
  '/number/:accountNumber',
  validate(accountNumberParam, 'params'),
  asyncHandler(controller.lookup),
);
accountRoutes.get('/:id', asyncHandler(controller.getOne));
