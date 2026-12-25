import { Router } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { validate } from '../../middlewares/validate.js';
import { requireAuth } from '../../middlewares/auth.js';
import { requireCompanyMembership } from '../../middlewares/requireCompanyMembership.js';
import { idParamsSchema } from '../../utils/queryHelpers.js';
import { jobsController } from './jobs.controller.js';
import {
  companyIdParamsSchema,
  companyJobParamsSchema,
  publicJobsQuerySchema,
  companyJobsQuerySchema,
  createJobSchema,
  updateJobSchema,
} from './jobs.schema.js';

// Public job browsing (Decision D3: open jobs of active companies)
export const publicJobsRouter = Router();
publicJobsRouter.get('/', validate({ query: publicJobsQuerySchema }), asyncHandler(jobsController.listPublic));
publicJobsRouter.get('/:id', validate({ params: idParamsSchema }), asyncHandler(jobsController.getPublic));

// Company-scoped Jobs CRUD
export const companyJobsRouter = Router({ mergeParams: true });
companyJobsRouter.use(requireAuth, requireCompanyMembership('company_admin', 'recruiter'));

companyJobsRouter.get(
  '/',
  validate({ params: companyIdParamsSchema, query: companyJobsQuerySchema }),
  asyncHandler(jobsController.listByCompany),
);
companyJobsRouter.post(
  '/',
  validate({ params: companyIdParamsSchema, body: createJobSchema }),
  asyncHandler(jobsController.create),
);
companyJobsRouter.get(
  '/:jobId',
  validate({ params: companyJobParamsSchema }),
  asyncHandler(jobsController.getByCompany),
);
companyJobsRouter.patch(
  '/:jobId',
  validate({ params: companyJobParamsSchema, body: updateJobSchema }),
  asyncHandler(jobsController.update),
);
companyJobsRouter.delete(
  '/:jobId',
  validate({ params: companyJobParamsSchema }),
  asyncHandler(jobsController.remove),
);
