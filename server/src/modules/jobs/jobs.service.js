import { withTransaction } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';
import { slugify } from '../../utils/queryHelpers.js';
import { catalogRepository } from '../catalog/catalog.repository.js';
import { jobsRepository } from './jobs.repository.js';

export const jobsService = {
  async listPublic(queryParams) {
    const { rows, total } = await jobsRepository.listPublic(queryParams);
    return { data: rows, page: queryParams.page, limit: queryParams.limit, total };
  },

  async getPublic(id) {
    const job = await jobsRepository.findPublicById(id);
    if (!job) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy tin tuyển dụng đang mở');
    return job;
  },

  async listByCompany(companyId, queryParams) {
    const { rows, total } = await jobsRepository.listByCompany(companyId, queryParams);
    return { data: rows, page: queryParams.page, limit: queryParams.limit, total };
  },

  async getByCompany(companyId, jobId) {
    const job = await jobsRepository.findByCompanyAndId(companyId, jobId);
    if (!job) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy tin tuyển dụng trong công ty này');
    return job;
  },

  async create(companyId, membership, input) {
    if (membership.companyStatus !== 'active') {
      throw new AppError(409, 'COMPANY_INACTIVE', 'Công ty đã ngừng hoạt động, không thể tạo tin tuyển dụng mới');
    }
    const category = await catalogRepository.findCategoryById(input.category_id);
    if (!category) throw new AppError(400, 'CATEGORY_NOT_FOUND', 'Danh mục việc làm không tồn tại');

    const baseSlug = input.slug || slugify(input.title) || `job-${Date.now()}`;
    const slug = input.slug ? baseSlug : `${baseSlug}-${Date.now().toString(36)}`;

    try {
      const jobId = await withTransaction(async (tx) => {
        const id = await jobsRepository.create(companyId, membership.id, { ...input, slug }, tx);
        if (input.skill_ids?.length) {
          await jobsRepository.replaceSkills(id, input.skill_ids, tx);
        }
        return id;
      });
      return jobsRepository.findByCompanyAndId(companyId, jobId);
    } catch (err) {
      if (err?.code === 'ER_DUP_ENTRY') {
        throw new AppError(409, 'JOB_SLUG_TAKEN', 'Slug tin tuyển dụng đã tồn tại trong công ty');
      }
      if (err?.code === 'ER_NO_REFERENCED_ROW_2') {
        throw new AppError(400, 'INVALID_REFERENCE', 'Một hoặc nhiều skill_id không tồn tại');
      }
      throw err;
    }
  },

  async update(companyId, jobId, input) {
    const existing = await this.getByCompany(companyId, jobId);

    if (input.category_id !== undefined) {
      const category = await catalogRepository.findCategoryById(input.category_id);
      if (!category) throw new AppError(400, 'CATEGORY_NOT_FOUND', 'Danh mục việc làm không tồn tại');
    }

    const patch = { ...input };
    delete patch.skill_ids;

    if (input.status === 'open' && !existing.published_at) {
      patch.published_at = new Date();
    }
    if (input.status === 'closed' && existing.status !== 'closed') {
      patch.closed_at = new Date();
    } else if (input.status === 'open') {
      patch.closed_at = null;
    }

    try {
      await withTransaction(async (tx) => {
        await jobsRepository.update(companyId, jobId, patch, tx);
        if (input.skill_ids !== undefined) {
          await jobsRepository.replaceSkills(jobId, input.skill_ids, tx);
        }
      });
      return jobsRepository.findByCompanyAndId(companyId, jobId);
    } catch (err) {
      if (err?.code === 'ER_NO_REFERENCED_ROW_2') {
        throw new AppError(400, 'INVALID_REFERENCE', 'Một hoặc nhiều skill_id không tồn tại');
      }
      throw err;
    }
  },

  /**
   * Nếu job chưa có application nào -> xóa vật lý (kèm job_skills).
   * Nếu job đã có application -> soft-close (chuyển status='closed') để bảo toàn dữ liệu lịch sử.
   */
  async remove(companyId, jobId) {
    await this.getByCompany(companyId, jobId);
    const appCount = await jobsRepository.countApplications(jobId);
    if (appCount > 0) {
      await jobsRepository.update(companyId, jobId, { status: 'closed', closed_at: new Date() });
      return {
        action: 'closed',
        message: 'Tin tuyển dụng đã có hồ sơ ứng tuyển nên được đóng để bảo toàn lịch sử',
        job: await jobsRepository.findByCompanyAndId(companyId, jobId),
      };
    }
    await jobsRepository.hardDelete(companyId, jobId);
    return { action: 'deleted' };
  },
};
