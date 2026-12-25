import { AppError } from '../utils/AppError.js';
import { usersRepository } from '../modules/users/users.repository.js';

/**
 * Custom middleware kiểm tra user có membership đang hoạt động trong công ty (:companyId)
 * và (nếu chỉ định) có ít nhất một vai trò công ty phù hợp.
 * Gắn req.membership = { id, companyId, userId, status, companyStatus, roles }.
 */
export function requireCompanyMembership(...allowedCompanyRoles) {
  return async (req, _res, next) => {
    if (!req.user) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Chưa đăng nhập hoặc phiên hết hạn'));
    }
    const companyId = Number(req.params.companyId);
    if (!Number.isSafeInteger(companyId) || companyId <= 0) {
      return next(new AppError(400, 'VALIDATION_ERROR', 'companyId không hợp lệ'));
    }

    try {
      const membership = await usersRepository.findMembershipWithRoles(req.user.id, companyId);
      if (!membership || membership.status !== 'active') {
        return next(new AppError(403, 'FORBIDDEN', 'Bạn không phải thành viên đang hoạt động của công ty này'));
      }
      if (allowedCompanyRoles.length > 0) {
        const hasRole = allowedCompanyRoles.some((r) => membership.roles.includes(r));
        if (!hasRole) {
          return next(new AppError(403, 'FORBIDDEN', 'Vai trò trong công ty của bạn không đủ quyền thực hiện thao tác này'));
        }
      }
      req.membership = membership;
      next();
    } catch (err) {
      next(err);
    }
  };
}
