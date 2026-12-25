import { z } from 'zod';
import { paginationSchema } from '../../utils/queryHelpers.js';

const employmentTypeEnum = z.enum(['full_time', 'part_time', 'contract', 'internship']);
const workModeEnum = z.enum(['onsite', 'hybrid', 'remote']);
const jobStatusEnum = z.enum(['draft', 'open', 'closed']);

export const companyJobParamsSchema = z.object({
  companyId: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  jobId: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});

export const companyIdParamsSchema = z.object({
  companyId: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});

export const publicJobsQuerySchema = paginationSchema.extend({
  search: z.string().trim().max(150).optional(),
  category_id: z.coerce.number().int().positive().optional(),
  skill_id: z.coerce.number().int().positive().optional(),
  company_id: z.coerce.number().int().positive().optional(),
  location: z.string().trim().max(150).optional(),
  employment_type: employmentTypeEnum.optional(),
  work_mode: workModeEnum.optional(),
  sortBy: z.enum(['published_at', 'created_at', 'salary_max', 'title']).optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
});

export const companyJobsQuerySchema = paginationSchema.extend({
  search: z.string().trim().max(150).optional(),
  status: jobStatusEnum.optional(),
  category_id: z.coerce.number().int().positive().optional(),
  sortBy: z.enum(['created_at', 'published_at', 'title', 'status']).optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
});

const baseJobFields = {
  category_id: z.coerce.number().int().positive(),
  title: z.string().trim().min(3, 'Tiêu đề tối thiểu 3 ký tự').max(200),
  slug: z.string().trim().min(2).max(220).regex(/^[a-z0-9-]+$/).optional(),
  description: z.string().trim().min(10, 'Mô tả công việc tối thiểu 10 ký tự').max(15000),
  requirements: z.string().max(10000).nullish(),
  location: z.string().trim().max(150).nullish(),
  employment_type: employmentTypeEnum.default('full_time'),
  work_mode: workModeEnum.default('onsite'),
  salary_min: z.coerce.number().nonnegative().nullish(),
  salary_max: z.coerce.number().nonnegative().nullish(),
  currency: z.string().trim().min(2).max(10).default('VND'),
  status: jobStatusEnum.default('draft'),
  skill_ids: z.array(z.coerce.number().int().positive()).max(30).default([]),
};

export const createJobSchema = z
  .object(baseJobFields)
  .refine(
    (b) => b.salary_min == null || b.salary_max == null || b.salary_max >= b.salary_min,
    { message: 'Mức lương tối đa phải lớn hơn hoặc bằng mức lương tối thiểu', path: ['salary_max'] },
  );

export const updateJobSchema = z
  .object({
    category_id: baseJobFields.category_id.optional(),
    title: baseJobFields.title.optional(),
    description: baseJobFields.description.optional(),
    requirements: baseJobFields.requirements.optional(),
    location: baseJobFields.location.optional(),
    employment_type: employmentTypeEnum.optional(),
    work_mode: workModeEnum.optional(),
    salary_min: baseJobFields.salary_min.optional(),
    salary_max: baseJobFields.salary_max.optional(),
    currency: z.string().trim().min(2).max(10).optional(),
    status: jobStatusEnum.optional(),
    skill_ids: z.array(z.coerce.number().int().positive()).max(30).optional(),
  })
  .refine((b) => Object.keys(b).length > 0, { message: 'Cần ít nhất một trường để cập nhật' })
  .refine(
    (b) => b.salary_min == null || b.salary_max == null || b.salary_max >= b.salary_min,
    { message: 'Mức lương tối đa phải lớn hơn hoặc bằng mức lương tối thiểu', path: ['salary_max'] },
  );
