import { Router } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { validate } from '../../middlewares/validate.js';
import { requireAuth } from '../../middlewares/auth.js';
import { requireRole } from '../../middlewares/requireRole.js';
import { requireCompanyMembership } from '../../middlewares/requireCompanyMembership.js';
import { emailController } from './email.controller.js';
import { companyIdParamsSchema, listEmailLogsQuerySchema } from './email.schema.js';

export const companyEmailLogsRouter = Router({ mergeParams: true });
companyEmailLogsRouter.get(
  '/',
  requireAuth,
  requireCompanyMembership('company_admin', 'recruiter'),
  validate({ params: companyIdParamsSchema, query: listEmailLogsQuerySchema }),
  asyncHandler(emailController.listByCompany),
);

export const adminEmailLogsRouter = Router();
adminEmailLogsRouter.get(
  '/',
  requireAuth,
  requireRole('platform_admin'),
  validate({ query: listEmailLogsQuerySchema }),
  asyncHandler(emailController.listAll),
);
