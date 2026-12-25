import { z } from 'zod';

const optionalUrl = z.string().trim().url('URL không hợp lệ').max(255).nullish().or(z.literal(''));

export const upsertCandidateProfileSchema = z.object({
  phone: z.string().trim().max(30).nullish(),
  headline: z.string().trim().max(200).nullish(),
  summary: z.string().max(5000).nullish(),
  years_of_experience: z.coerce.number().int().min(0).max(60).default(0),
  location: z.string().trim().max(150).nullish(),
  linkedin_url: optionalUrl,
  portfolio_url: optionalUrl,
});
