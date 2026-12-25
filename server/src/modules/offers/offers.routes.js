import { Router } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { validate } from '../../middlewares/validate.js';
import { requireAuth } from '../../middlewares/auth.js';
import { requireRole } from '../../middlewares/requireRole.js';
import { requireCompanyMembership } from '../../middlewares/requireCompanyMembership.js';
import { offersController } from './offers.controller.js';
import {
  companyIdParamsSchema,
  companyAppParamsSchema,
  companyOfferParamsSchema,
  offerIdParamsSchema,
  listOffersQuerySchema,
  createOfferSchema,
  respondOfferSchema,
} from './offers.schema.js';

// /api/companies/:companyId/applications/:applicationId/offers
export const companyAppOffersRouter = Router({ mergeParams: true });
companyAppOffersRouter.post(
  '/',
  requireAuth,
  requireCompanyMembership('company_admin', 'recruiter'),
  validate({ params: companyAppParamsSchema, body: createOfferSchema }),
  asyncHandler(offersController.create),
);

// /api/companies/:companyId/offers
export const companyOffersRouter = Router({ mergeParams: true });
companyOffersRouter.use(requireAuth, requireCompanyMembership('company_admin', 'recruiter'));
companyOffersRouter.get(
  '/',
  validate({ params: companyIdParamsSchema, query: listOffersQuerySchema }),
  asyncHandler(offersController.listByCompany),
);
companyOffersRouter.post(
  '/:offerId/send',
  validate({ params: companyOfferParamsSchema }),
  asyncHandler(offersController.send),
);
companyOffersRouter.post(
  '/:offerId/withdraw',
  validate({ params: companyOfferParamsSchema }),
  asyncHandler(offersController.withdraw),
);

// /api/candidate/offers
export const candidateOffersRouter = Router();
candidateOffersRouter.use(requireAuth, requireRole('candidate'));
candidateOffersRouter.get(
  '/',
  validate({ query: listOffersQuerySchema }),
  asyncHandler(offersController.listForCandidate),
);
candidateOffersRouter.post(
  '/:offerId/respond',
  validate({ params: offerIdParamsSchema, body: respondOfferSchema }),
  asyncHandler(offersController.respond),
);
