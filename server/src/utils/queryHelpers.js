import { z } from 'zod';

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});

export const idParamsSchema = z.object({
  id: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});

/**
 * Xây dựng mệnh đề ORDER BY an toàn từ whitelist cột.
 * Không bao giờ nối trực tiếp tên cột do client gửi vào SQL.
 */
export function buildSortClause(sortBy, sortOrder, allowedMap, defaultClause, tieBreaker = null) {
  const column = sortBy && Object.prototype.hasOwnProperty.call(allowedMap, sortBy) ? allowedMap[sortBy] : null;
  if (!column) return defaultClause;
  const dir = String(sortOrder || '').toLowerCase() === 'asc' ? 'ASC' : 'DESC';
  const idCol = tieBreaker ?? (column.includes('.') ? `${column.split('.')[0]}.id DESC` : 'id DESC');
  return `${column} ${dir}, ${idCol}`;
}

export function slugify(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
