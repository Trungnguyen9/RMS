import { z } from 'zod';
import { paginationSchema } from '../../utils/queryHelpers.js';

export const companyIdParamsSchema = z.object({
  companyId: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});

export const membershipParamsSchema = z.object({
  companyId: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  membershipId: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});

export const listCompaniesQuerySchema = paginationSchema.extend({
  search: z.string().trim().max(150).optional(),
  status: z.enum(['active', 'inactive']).optional(),
  sortBy: z.enum(['created_at', 'name', 'status']).optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
});

const optionalUrl = z.string().trim().url('URL không hợp lệ').max(255).nullish().or(z.literal(''));

export const createCompanySchema = z.object({
  name: z.string().trim().min(2, 'Tên công ty tối thiểu 2 ký tự').max(150),
  slug: z.string().trim().min(2).max(160).regex(/^[a-z0-9-]+$/, 'Slug chỉ gồm chữ thường, số và dấu gạch ngang').optional(),
  description: z.string().max(5000).nullish(),
  website: optionalUrl,
  industry: z.string().trim().max(100).nullish(),
  location: z.string().trim().max(150).nullish(),
  status: z.enum(['active', 'inactive']).default('active'),
});

export const updateCompanySchema = z
  .object({
    name: z.string().trim().min(2).max(150).optional(),
    description: z.string().max(5000).nullable().optional(),
    website: optionalUrl,
    industry: z.string().trim().max(100).nullable().optional(),
    location: z.string().trim().max(150).nullable().optional(),
    status: z.enum(['active', 'inactive']).optional(),
  })
  .refine((b) => Object.keys(b).length > 0, { message: 'Cần ít nhất một trường để cập nhật' });

export const companyRoleEnum = z.enum(['company_admin', 'recruiter', 'interviewer']);

export const listMembershipsQuerySchema = paginationSchema.extend({
  search: z.string().trim().max(150).optional(),
  status: z.enum(['active', 'inactive']).optional(),
  role: companyRoleEnum.optional(),
  sortBy: z.enum(['created_at', 'name', 'status']).optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
});

export const addMembershipSchema = z.object({
  email: z.string().trim().toLowerCase().email('Email không hợp lệ').max(255),
  roles: z.array(companyRoleEnum).min(1, 'Cần chọn ít nhất một vai trò công ty'),
});

export const updateMembershipSchema = z
  .object({
    status: z.enum(['active', 'inactive']).optional(),
    roles: z.array(companyRoleEnum).min(1, 'Cần ít nhất một vai trò công ty').optional(),
  })
  .refine((b) => Object.keys(b).length > 0, { message: 'Cần ít nhất một trường để cập nhật' });
