import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { validate } from '../../middlewares/validate.js';
import { requireAuth } from '../../middlewares/auth.js';
import { requireRole } from '../../middlewares/requireRole.js';
import { requireCompanyMembership } from '../../middlewares/requireCompanyMembership.js';
import { dashboardController } from './dashboard.controller.js';

const companyIdParamsSchema = z.object({
  companyId: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});

export const companyDashboardRouter = Router({ mergeParams: true });
companyDashboardRouter.get(
  '/',
  requireAuth,
  requireCompanyMembership('company_admin', 'recruiter'),
  validate({ params: companyIdParamsSchema }),
  asyncHandler(dashboardController.getCompanyDashboard),
);

export const adminDashboardRouter = Router();
adminDashboardRouter.get(
  '/',
  requireAuth,
  requireRole('platform_admin'),
  asyncHandler(dashboardController.getPlatformDashboard),
);
