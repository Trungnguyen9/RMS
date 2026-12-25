import { z } from 'zod';
import { paginationSchema } from '../../utils/queryHelpers.js';

export const companyIdParamsSchema = z.object({
  companyId: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});

export const listEmailLogsQuerySchema = paginationSchema.extend({
  event_type: z.string().trim().max(64).optional(),
  status: z.enum(['sent', 'failed']).optional(),
  company_id: z.coerce.number().int().positive().optional(),
});
