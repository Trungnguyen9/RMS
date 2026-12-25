import { withTransaction } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';
import { slugify } from '../../utils/queryHelpers.js';
import { usersRepository } from '../users/users.repository.js';
import { companiesRepository } from './companies.repository.js';

export const companiesService = {
  async list(queryParams) {
    const { rows, total } = await companiesRepository.list(queryParams);
    return { data: rows, page: queryParams.page, limit: queryParams.limit, total };
  },

  async getById(companyId, user) {
    const company = await companiesRepository.findById(companyId);
    if (!company) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy công ty');

    const isPlatformAdmin = user.roles.includes('platform_admin');
    if (!isPlatformAdmin) {
      const membership = await usersRepository.findMembershipWithRoles(user.id, companyId);
      if (!membership || membership.status !== 'active') {
        throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền xem thông tin công ty này');
      }
    }
    return company;
  },

  async create(input) {
    const slug = input.slug || slugify(input.name);
    if (!slug) throw new AppError(400, 'VALIDATION_ERROR', 'Không thể tạo slug hợp lệ từ tên công ty');
    if (await companiesRepository.findBySlug(slug)) {
      throw new AppError(409, 'SLUG_TAKEN', 'Slug công ty đã tồn tại');
    }
    try {
      const id = await companiesRepository.create({ ...input, slug });
      return companiesRepository.findById(id);
    } catch (err) {
      if (err?.code === 'ER_DUP_ENTRY') throw new AppError(409, 'SLUG_TAKEN', 'Slug công ty đã tồn tại');
      throw err;
    }
  },

  async update(companyId, input, user) {
    const company = await companiesRepository.findById(companyId);
    if (!company) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy công ty');

    const isPlatformAdmin = user.roles.includes('platform_admin');
    if (!isPlatformAdmin) {
      const membership = await usersRepository.findMembershipWithRoles(user.id, companyId);
      if (!membership || membership.status !== 'active' || !membership.roles.includes('company_admin')) {
        throw new AppError(403, 'FORBIDDEN', 'Chỉ Platform Admin hoặc Company Admin mới được cập nhật công ty');
      }
      if (input.status !== undefined) {
        throw new AppError(403, 'FORBIDDEN', 'Chỉ Platform Admin mới được thay đổi trạng thái hoạt động của công ty');
      }
    }

    await companiesRepository.update(companyId, input);
    return companiesRepository.findById(companyId);
  },

  /** Soft-deactivate công ty thay vì xóa vật lý để bảo toàn dữ liệu lịch sử tuyển dụng. */
  async deactivate(companyId) {
    const company = await companiesRepository.findById(companyId);
    if (!company) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy công ty');
    await companiesRepository.update(companyId, { status: 'inactive' });
    return companiesRepository.findById(companyId);
  },

  async listMemberships(companyId, queryParams) {
    const { rows, total } = await companiesRepository.listMemberships(companyId, queryParams);
    return { data: rows, page: queryParams.page, limit: queryParams.limit, total };
  },

  async addMembership(companyId, { email, roles }) {
    const user = await usersRepository.findByEmail(email);
    if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'Không tìm thấy tài khoản với email này');
    if (user.status !== 'active') {
      throw new AppError(409, 'ACCOUNT_SUSPENDED', 'Tài khoản này đang bị tạm khóa');
    }
    const existing = await companiesRepository.findMembershipByUser(companyId, user.id);
    if (existing) {
      throw new AppError(409, 'MEMBERSHIP_EXISTS', 'Tài khoản này đã có membership trong công ty');
    }

    const membershipId = await withTransaction(async (tx) => {
      const id = await companiesRepository.createMembership(companyId, user.id, tx);
      await companiesRepository.replaceMembershipRoles(id, roles, tx);
      return id;
    });
    return companiesRepository.findMembershipById(companyId, membershipId);
  },

  async updateMembership(companyId, membershipId, { status, roles }) {
    const membership = await companiesRepository.findMembershipById(companyId, membershipId);
    if (!membership) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy thành viên trong công ty');

    const wasAdmin = membership.status === 'active' && membership.roles.includes('company_admin');
    const willBeActive = (status ?? membership.status) === 'active';
    const nextRoles = roles ?? membership.roles;
    const willBeAdmin = willBeActive && nextRoles.includes('company_admin');

    if (wasAdmin && !willBeAdmin) {
      const remainingAdmins = await companiesRepository.countActiveCompanyAdmins(companyId, membershipId);
      if (remainingAdmins === 0) {
        throw new AppError(409, 'LAST_COMPANY_ADMIN', 'Không thể gỡ hoặc khóa Company Admin cuối cùng của công ty');
      }
    }

    await withTransaction(async (tx) => {
      if (status !== undefined) {
        await companiesRepository.updateMembershipStatus(companyId, membershipId, status, tx);
      }
      if (roles !== undefined) {
        await companiesRepository.replaceMembershipRoles(membershipId, roles, tx);
      }
    });

    return companiesRepository.findMembershipById(companyId, membershipId);
  },
};
