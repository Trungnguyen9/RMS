import { AppError } from '../../utils/AppError.js';
import { slugify } from '../../utils/queryHelpers.js';
import { catalogRepository } from './catalog.repository.js';

export const catalogService = {
  async listCategories(queryParams) {
    const { rows, total } = await catalogRepository.listCategories(queryParams);
    return { data: rows, page: queryParams.page, limit: queryParams.limit, total };
  },

  async getCategory(id) {
    const cat = await catalogRepository.findCategoryById(id);
    if (!cat) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy danh mục việc làm');
    return cat;
  },

  async createCategory(input) {
    const slug = input.slug || slugify(input.name);
    if (!slug) throw new AppError(400, 'VALIDATION_ERROR', 'Tên danh mục không hợp lệ');
    try {
      const id = await catalogRepository.createCategory({ ...input, slug });
      return catalogRepository.findCategoryById(id);
    } catch (err) {
      if (err?.code === 'ER_DUP_ENTRY') {
        throw new AppError(409, 'CATEGORY_EXISTS', 'Tên hoặc slug danh mục đã tồn tại');
      }
      throw err;
    }
  },

  async updateCategory(id, input) {
    await this.getCategory(id);
    const patch = { ...input };
    if (input.name) patch.slug = slugify(input.name);
    try {
      await catalogRepository.updateCategory(id, patch);
      return catalogRepository.findCategoryById(id);
    } catch (err) {
      if (err?.code === 'ER_DUP_ENTRY') {
        throw new AppError(409, 'CATEGORY_EXISTS', 'Tên hoặc slug danh mục đã tồn tại');
      }
      throw err;
    }
  },

  async deleteCategory(id) {
    await this.getCategory(id);
    const jobCount = await catalogRepository.countJobsByCategory(id);
    if (jobCount > 0) {
      throw new AppError(409, 'CATEGORY_IN_USE', 'Không thể xóa danh mục đang có tin tuyển dụng sử dụng');
    }
    await catalogRepository.deleteCategory(id);
  },

  async listSkills(queryParams) {
    return { data: await catalogRepository.listSkills(queryParams) };
  },

  async createSkill(input) {
    const slug = input.slug || slugify(input.name);
    if (!slug) throw new AppError(400, 'VALIDATION_ERROR', 'Tên kỹ năng không hợp lệ');
    try {
      const id = await catalogRepository.createSkill({ name: input.name, slug });
      return catalogRepository.findSkillById(id);
    } catch (err) {
      if (err?.code === 'ER_DUP_ENTRY') {
        throw new AppError(409, 'SKILL_EXISTS', 'Kỹ năng đã tồn tại');
      }
      throw err;
    }
  },
};
