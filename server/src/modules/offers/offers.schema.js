import { z } from 'zod';
import { paginationSchema } from '../../utils/queryHelpers.js';

export const OFFER_STATUSES = ['draft', 'sent', 'accepted', 'declined', 'expired', 'withdrawn', 'superseded'];

export const companyIdParamsSchema = z.object({
  companyId: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});

export const companyAppParamsSchema = z.object({
  companyId: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  applicationId: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});

export const companyOfferParamsSchema = z.object({
  companyId: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  offerId: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});

export const offerIdParamsSchema = z.object({
  offerId: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});

export const listOffersQuerySchema = paginationSchema.extend({
  status: z.enum(OFFER_STATUSES).optional(),
  application_id: z.coerce.number().int().positive().optional(),
  sortBy: z.enum(['created_at', 'sent_at', 'expires_at', 'status']).optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
});

export const createOfferSchema = z.object({
  salary_amount: z.coerce.number().positive('Mức lương đề nghị phải lớn hơn 0'),
  currency: z.string().trim().min(2).max(10).default('VND'),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày bắt đầu phải có định dạng YYYY-MM-DD'),
  expires_at: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Thời hạn offer không hợp lệ'),
  benefits: z.string().max(5000).nullish(),
  notes: z.string().max(3000).nullish(),
  send_now: z.boolean().default(false),
});

export const respondOfferSchema = z.object({
  decision: z.enum(['accepted', 'declined']),
  response_note: z.string().trim().max(500).nullish(),
});
