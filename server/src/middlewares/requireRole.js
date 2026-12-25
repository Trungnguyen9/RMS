import { AppError } from '../utils/AppError.js';

/**
 * Middleware kiểm tra vai trò toàn hệ thống (global roles trong bảng user_roles).
 * Phải đứng sau requireAuth.
 */
export function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Chưa đăng nhập hoặc phiên hết hạn'));
    }
    const userRoles = req.user.roles ?? [];
    const hasRole = allowedRoles.some((role) => userRoles.includes(role));
    if (!hasRole) {
      return next(new AppError(403, 'FORBIDDEN', 'Bạn không có quyền thực hiện thao tác này'));
    }
    next();
  };
}
