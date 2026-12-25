import { Router } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { validate } from '../../middlewares/validate.js';
import { requireAuth } from '../../middlewares/auth.js';
import { requireRole } from '../../middlewares/requireRole.js';
import { idParamsSchema } from '../../utils/queryHelpers.js';
import { catalogController } from './catalog.controller.js';
import {
  listCategoriesQuerySchema,
  createCategorySchema,
  updateCategorySchema,
  listSkillsQuerySchema,
  createSkillSchema,
} from './catalog.schema.js';

export const jobCategoriesRouter = Router();
jobCategoriesRouter.get('/', validate({ query: listCategoriesQuerySchema }), asyncHandler(catalogController.listCategories));
jobCategoriesRouter.get('/:id', validate({ params: idParamsSchema }), asyncHandler(catalogController.getCategory));
jobCategoriesRouter.post(
  '/',
  requireAuth,
  requireRole('platform_admin'),
  validate({ body: createCategorySchema }),
  asyncHandler(catalogController.createCategory),
);
jobCategoriesRouter.patch(
  '/:id',
  requireAuth,
  requireRole('platform_admin'),
  validate({ params: idParamsSchema, body: updateCategorySchema }),
  asyncHandler(catalogController.updateCategory),
);
jobCategoriesRouter.delete(
  '/:id',
  requireAuth,
  requireRole('platform_admin'),
  validate({ params: idParamsSchema }),
  asyncHandler(catalogController.deleteCategory),
);

export const skillsRouter = Router();
skillsRouter.get('/', validate({ query: listSkillsQuerySchema }), asyncHandler(catalogController.listSkills));
skillsRouter.post(
  '/',
  requireAuth,
  validate({ body: createSkillSchema }),
  asyncHandler(catalogController.createSkill),
);
