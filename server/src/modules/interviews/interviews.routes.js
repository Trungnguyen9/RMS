import { Router } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { validate } from '../../middlewares/validate.js';
import { requireAuth } from '../../middlewares/auth.js';
import { requireRole } from '../../middlewares/requireRole.js';
import { requireCompanyMembership } from '../../middlewares/requireCompanyMembership.js';
import { interviewsController } from './interviews.controller.js';
import {
  companyIdParamsSchema,
  companyAppParamsSchema,
  companyInterviewParamsSchema,
  interviewIdParamsSchema,
  listInterviewsQuerySchema,
  scheduleInterviewSchema,
  updateInterviewSchema,
  submitFeedbackSchema,
} from './interviews.schema.js';

// /api/companies/:companyId/applications/:applicationId/interviews
export const companyAppInterviewsRouter = Router({ mergeParams: true });
companyAppInterviewsRouter.post(
  '/',
  requireAuth,
  requireCompanyMembership('company_admin', 'recruiter'),
  validate({ params: companyAppParamsSchema, body: scheduleInterviewSchema }),
  asyncHandler(interviewsController.schedule),
);

// /api/companies/:companyId/interviews
export const companyInterviewsRouter = Router({ mergeParams: true });
companyInterviewsRouter.use(requireAuth, requireCompanyMembership('company_admin', 'recruiter'));
companyInterviewsRouter.get(
  '/',
  validate({ params: companyIdParamsSchema, query: listInterviewsQuerySchema }),
  asyncHandler(interviewsController.listByCompany),
);
companyInterviewsRouter.get(
  '/:interviewId',
  validate({ params: companyInterviewParamsSchema }),
  asyncHandler(interviewsController.getByCompany),
);
companyInterviewsRouter.patch(
  '/:interviewId',
  validate({ params: companyInterviewParamsSchema, body: updateInterviewSchema }),
  asyncHandler(interviewsController.updateByCompany),
);

// /api/interviewer/interviews
export const interviewerInterviewsRouter = Router();
interviewerInterviewsRouter.get(
  '/',
  requireAuth,
  validate({ query: listInterviewsQuerySchema }),
  asyncHandler(interviewsController.listForInterviewer),
);

// /api/candidate/interviews
export const candidateInterviewsRouter = Router();
candidateInterviewsRouter.get(
  '/',
  requireAuth,
  requireRole('candidate'),
  validate({ query: listInterviewsQuerySchema }),
  asyncHandler(interviewsController.listForCandidate),
);

// /api/interviews/:interviewId/feedback
export const interviewFeedbackRouter = Router();
interviewFeedbackRouter.post(
  '/:interviewId/feedback',
  requireAuth,
  validate({ params: interviewIdParamsSchema, body: submitFeedbackSchema }),
  asyncHandler(interviewsController.submitFeedback),
);
interviewFeedbackRouter.get(
  '/:interviewId/feedback',
  requireAuth,
  validate({ params: interviewIdParamsSchema }),
  asyncHandler(interviewsController.listFeedback),
);
