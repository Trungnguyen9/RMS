import { z } from 'zod';
import { paginationSchema } from '../../utils/queryHelpers.js';

export const APPLICATION_STATUSES = [
  'pending',
  'reviewing',
  'shortlisted',
  'interviewing',
  'offered',
  'hired',
  'rejected',
  'withdrawn',
];

export const RECRUITER_ALLOWED_TRANSITIONS = {
  pending: ['reviewing', 'shortlisted', 'rejected'],
  reviewing: ['shortlisted', 'interviewing', 'rejected'],
  shortlisted: ['interviewing', 'offered', 'rejected'],
  interviewing: ['offered', 'rejected'],
  offered: ['rejected'],
  hired: [],
  rejected: [],
  withdrawn: [],
};

// Decision D4: Candidate only withdraws before `offered`
export const CANDIDATE_WITHDRAWABLE_STATUSES = new Set([
  'pending',
  'reviewing',
  'shortlisted',
  'interviewing',
]);

export const jobIdParamsSchema = z.object({
  jobId: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});

export const companyAppParamsSchema = z.object({
  companyId: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  applicationId: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});

export const companyIdParamsSchema = z.object({
  companyId: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});

export const applyJobSchema = z.object({
  cover_letter: z.string().trim().max(5000).nullish(),
});

export const listCandidateAppsQuerySchema = paginationSchema.extend({
  status: z.enum(APPLICATION_STATUSES).optional(),
  sortBy: z.enum(['applied_at', 'status', 'updated_at']).optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
});

export const listCompanyAppsQuerySchema = paginationSchema.extend({
  search: z.string().trim().max(150).optional(),
  status: z.enum(APPLICATION_STATUSES).optional(),
  job_id: z.coerce.number().int().positive().optional(),
  sortBy: z.enum(['applied_at', 'status', 'updated_at']).optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
});

export const updateApplicationStatusSchema = z.object({
  status: z.enum(['reviewing', 'shortlisted', 'interviewing', 'offered', 'rejected']),
  note: z.string().trim().max(500).nullish(),
});

export const withdrawApplicationSchema = z.object({
  note: z.string().trim().max(500).nullish(),
});
