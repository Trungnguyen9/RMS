import { z } from 'zod';
import { paginationSchema } from '../../utils/queryHelpers.js';

export const listCategoriesQuerySchema = paginationSchema.extend({
  search: z.string().trim().max(100).optional(),
  sortBy: z.enum(['name', 'created_at']).optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
});

export const createCategorySchema = z.object({
  name: z.string().trim().min(2, 'Tên danh mục tối thiểu 2 ký tự').max(100),
  slug: z.string().trim().min(2).max(120).regex(/^[a-z0-9-]+$/).optional(),
  description: z.string().max(500).nullish(),
});

export const updateCategorySchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    description: z.string().max(500).nullable().optional(),
  })
  .refine((b) => Object.keys(b).length > 0, { message: 'Cần ít nhất một trường để cập nhật' });

export const listSkillsQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
});

export const createSkillSchema = z.object({
  name: z.string().trim().min(1, 'Tên kỹ năng không được để trống').max(100),
  slug: z.string().trim().min(1).max(120).regex(/^[a-z0-9-]+$/).optional(),
});
