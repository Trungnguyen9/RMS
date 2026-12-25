import { Router } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { validate } from '../../middlewares/validate.js';
import { requireAuth } from '../../middlewares/auth.js';
import { requireRole } from '../../middlewares/requireRole.js';
import { requireCompanyMembership } from '../../middlewares/requireCompanyMembership.js';
import { idParamsSchema } from '../../utils/queryHelpers.js';
import { applicationsController } from './applications.controller.js';
import {
  jobIdParamsSchema,
  companyIdParamsSchema,
  companyAppParamsSchema,
  applyJobSchema,
  listCandidateAppsQuerySchema,
  listCompanyAppsQuerySchema,
  updateApplicationStatusSchema,
  withdrawApplicationSchema,
} from './applications.schema.js';

// POST /api/jobs/:jobId/applications
export const jobApplyRouter = Router({ mergeParams: true });
jobApplyRouter.post(
  '/',
  requireAuth,
  requireRole('candidate'),
  validate({ params: jobIdParamsSchema, body: applyJobSchema }),
  asyncHandler(applicationsController.apply),
);

// /api/candidate/applications
export const candidateApplicationsRouter = Router();
candidateApplicationsRouter.use(requireAuth, requireRole('candidate'));
candidateApplicationsRouter.get(
  '/',
  validate({ query: listCandidateAppsQuerySchema }),
  asyncHandler(applicationsController.listForCandidate),
);
candidateApplicationsRouter.get(
  '/:id',
  validate({ params: idParamsSchema }),
  asyncHandler(applicationsController.getForCandidate),
);
candidateApplicationsRouter.post(
  '/:id/withdraw',
  validate({ params: idParamsSchema, body: withdrawApplicationSchema }),
  asyncHandler(applicationsController.withdraw),
);

// /api/companies/:companyId/applications
export const companyApplicationsRouter = Router({ mergeParams: true });
companyApplicationsRouter.use(requireAuth, requireCompanyMembership('company_admin', 'recruiter'));
companyApplicationsRouter.get(
  '/',
  validate({ params: companyIdParamsSchema, query: listCompanyAppsQuerySchema }),
  asyncHandler(applicationsController.listForCompany),
);
companyApplicationsRouter.get(
  '/:applicationId',
  validate({ params: companyAppParamsSchema }),
  asyncHandler(applicationsController.getForCompany),
);
companyApplicationsRouter.patch(
  '/:applicationId/status',
  validate({ params: companyAppParamsSchema, body: updateApplicationStatusSchema }),
  asyncHandler(applicationsController.updateStatusByCompany),
);

// /api/applications/:id/resume (authorized private snapshot download)
export const applicationResumeRouter = Router();
applicationResumeRouter.get(
  '/:id/resume',
  requireAuth,
  validate({ params: idParamsSchema }),
  asyncHandler(applicationsController.downloadResumeSnapshot),
);
