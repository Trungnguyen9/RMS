import { Router } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { validate } from '../../middlewares/validate.js';
import { requireAuth } from '../../middlewares/auth.js';
import { requireRole } from '../../middlewares/requireRole.js';
import { requireCompanyMembership } from '../../middlewares/requireCompanyMembership.js';
import { companiesController } from './companies.controller.js';
import {
  companyIdParamsSchema,
  membershipParamsSchema,
  listCompaniesQuerySchema,
  createCompanySchema,
  updateCompanySchema,
  listMembershipsQuerySchema,
  addMembershipSchema,
  updateMembershipSchema,
} from './companies.schema.js';

const router = Router();
router.use(requireAuth);

// Companies CRUD
router.get(
  '/',
  requireRole('platform_admin'),
  validate({ query: listCompaniesQuerySchema }),
  asyncHandler(companiesController.list),
);
router.post(
  '/',
  requireRole('platform_admin'),
  validate({ body: createCompanySchema }),
  asyncHandler(companiesController.create),
);
router.get(
  '/:companyId',
  validate({ params: companyIdParamsSchema }),
  asyncHandler(companiesController.get),
);
router.patch(
  '/:companyId',
  validate({ params: companyIdParamsSchema, body: updateCompanySchema }),
  asyncHandler(companiesController.update),
);
router.delete(
  '/:companyId',
  requireRole('platform_admin'),
  validate({ params: companyIdParamsSchema }),
  asyncHandler(companiesController.deactivate),
);

// Company Memberships
router.get(
  '/:companyId/memberships',
  requireCompanyMembership('company_admin', 'recruiter'),
  validate({ params: companyIdParamsSchema, query: listMembershipsQuerySchema }),
  asyncHandler(companiesController.listMemberships),
);
router.post(
  '/:companyId/memberships',
  requireCompanyMembership('company_admin'),
  validate({ params: companyIdParamsSchema, body: addMembershipSchema }),
  asyncHandler(companiesController.addMembership),
);
router.patch(
  '/:companyId/memberships/:membershipId',
  requireCompanyMembership('company_admin'),
  validate({ params: membershipParamsSchema, body: updateMembershipSchema }),
  asyncHandler(companiesController.updateMembership),
);

export default router;
