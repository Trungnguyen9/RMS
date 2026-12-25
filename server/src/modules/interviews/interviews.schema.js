import { z } from 'zod';
import { paginationSchema } from '../../utils/queryHelpers.js';

export const companyIdParamsSchema = z.object({
  companyId: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});

export const companyAppParamsSchema = z.object({
  companyId: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  applicationId: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});

export const companyInterviewParamsSchema = z.object({
  companyId: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  interviewId: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});

export const interviewIdParamsSchema = z.object({
  interviewId: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});

export const listInterviewsQuerySchema = paginationSchema.extend({
  status: z.enum(['scheduled', 'completed', 'cancelled']).optional(),
  application_id: z.coerce.number().int().positive().optional(),
  sortBy: z.enum(['scheduled_at', 'created_at', 'status']).optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
});

export const scheduleInterviewSchema = z.object({
  round_number: z.coerce.number().int().min(1).max(20).optional(),
  title: z.string().trim().min(3, 'Tiêu đề buổi phỏng vấn tối thiểu 3 ký tự').max(200),
  scheduled_at: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Thời gian phỏng vấn không hợp lệ'),
  duration_minutes: z.coerce.number().int().min(15).max(480).default(60),
  mode: z.enum(['online', 'onsite', 'phone']).default('online'),
  location_or_link: z.string().trim().max(500).nullish(),
  notes: z.string().max(3000).nullish(),
  participants: z
    .array(
      z.object({
        company_membership_id: z.coerce.number().int().positive(),
        participant_role: z.enum(['lead', 'interviewer', 'observer']).default('interviewer'),
      }),
    )
    .min(1, 'Cần phân công ít nhất một người phỏng vấn')
    .max(10),
});

export const updateInterviewSchema = z
  .object({
    title: z.string().trim().min(3).max(200).optional(),
    scheduled_at: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Thời gian phỏng vấn không hợp lệ').optional(),
    duration_minutes: z.coerce.number().int().min(15).max(480).optional(),
    mode: z.enum(['online', 'onsite', 'phone']).optional(),
    location_or_link: z.string().trim().max(500).nullable().optional(),
    notes: z.string().max(3000).nullable().optional(),
    status: z.enum(['scheduled', 'completed', 'cancelled']).optional(),
  })
  .refine((b) => Object.keys(b).length > 0, { message: 'Cần ít nhất một trường để cập nhật' });

export const submitFeedbackSchema = z.object({
  rating: z.coerce.number().int().min(1, 'Đánh giá từ 1 đến 5').max(5, 'Đánh giá từ 1 đến 5'),
  recommendation: z.enum(['strong_hire', 'hire', 'neutral', 'no_hire']),
  strengths: z.string().trim().max(3000).nullish(),
  weaknesses: z.string().trim().max(3000).nullish(),
  comments: z.string().trim().min(5, 'Nhận xét tối thiểu 5 ký tự').max(5000),
});
