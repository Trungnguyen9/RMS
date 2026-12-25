import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { usersRepository } from '../modules/users/users.repository.js';

const unauthorized = (message = 'Chưa đăng nhập hoặc phiên hết hạn') => new AppError(401, 'UNAUTHORIZED', message);

/**
 * Đọc "Authorization: Bearer <token>", xác thực JWT, kiểm tra trạng thái tài khoản
 * và gắn req.user = { id, email, name, status, roles }.
 */
export async function requireAuth(req, _res, next) {
  const match = /^Bearer (.+)$/i.exec(req.headers.authorization ?? '');
  if (!match) return next(unauthorized());
  let id;
  try {
    const payload = jwt.verify(match[1], env.jwtSecret);
    id = Number(payload.sub);
    if (!Number.isSafeInteger(id) || id <= 0) return next(unauthorized());
  } catch {
    return next(unauthorized());
  }

  try {
    const user = await usersRepository.findById(id);
    if (!user) return next(unauthorized());
    if (user.status !== 'active') {
      return next(new AppError(403, 'ACCOUNT_SUSPENDED', 'Tài khoản đã bị tạm khóa'));
    }
    const roles = await usersRepository.findRolesByUserId(id);
    req.user = {
      id: user.id,
      email: user.email,
      name: user.name,
      status: user.status,
      roles,
    };
    next();
  } catch (err) {
    next(err);
  }
}
