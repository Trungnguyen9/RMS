import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { withTransaction } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';
import { usersRepository } from '../users/users.repository.js';

// hash giả để so sánh khi email không tồn tại, tránh lộ email qua thời gian phản hồi
const DUMMY_HASH = bcrypt.hashSync('dummy-password', 10);

const toPublic = ({ password_hash: _omit, ...user }) => user;
const signToken = (userId) => jwt.sign({ sub: String(userId) }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });
const emailTaken = () => new AppError(409, 'EMAIL_TAKEN', 'Email đã được đăng ký');

async function buildAuthUser(user) {
  const [roles, memberships] = await Promise.all([
    usersRepository.findRolesByUserId(user.id),
    usersRepository.findActiveMembershipsByUserId(user.id),
  ]);
  return { ...toPublic(user), roles, memberships };
}

export const authService = {
  async register({ email, password, name }) {
    if (await usersRepository.findByEmail(email)) throw emailTaken();
    const passwordHash = await bcrypt.hash(password, 10);
    let id;
    try {
      id = await withTransaction(async (tx) => {
        const newId = await usersRepository.create({ email, passwordHash, name }, tx);
        await usersRepository.addGlobalRole(newId, 'candidate', tx);
        return newId;
      });
    } catch (err) {
      if (err?.code === 'ER_DUP_ENTRY') throw emailTaken();
      throw err;
    }
    const user = await usersRepository.findById(id);
    return { user: await buildAuthUser(user), token: signToken(id) };
  },

  async login({ email, password }) {
    const user = await usersRepository.findByEmail(email);
    const ok = await bcrypt.compare(password, user?.password_hash ?? DUMMY_HASH);
    if (!user || !ok) throw new AppError(401, 'INVALID_CREDENTIALS', 'Email hoặc mật khẩu không đúng');
    if (user.status !== 'active') {
      throw new AppError(403, 'ACCOUNT_SUSPENDED', 'Tài khoản đã bị tạm khóa');
    }
    return { user: await buildAuthUser(user), token: signToken(user.id) };
  },

  async me(userId) {
    const user = await usersRepository.findById(userId);
    if (!user) throw new AppError(401, 'UNAUTHORIZED', 'Tài khoản không còn tồn tại');
    if (user.status !== 'active') {
      throw new AppError(403, 'ACCOUNT_SUSPENDED', 'Tài khoản đã bị tạm khóa');
    }
    return buildAuthUser(user);
  },
};
