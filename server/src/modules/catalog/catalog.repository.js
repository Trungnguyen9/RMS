import { query, execute } from '../../config/db.js';
import { buildSortClause } from '../../utils/queryHelpers.js';

const CATEGORY_SORT_MAP = {
  name: 'name',
  created_at: 'created_at',
};

export const catalogRepository = {
  async listCategories({ page, limit, search, sortBy, sortOrder }) {
    const where = [];
    const params = [];
    if (search) {
      where.push('(name LIKE ? OR description LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const orderSql = buildSortClause(sortBy, sortOrder, CATEGORY_SORT_MAP, 'name ASC, id ASC', 'id ASC');

    const rows = await query(
      `SELECT id, name, slug, description, created_at, updated_at
       FROM job_categories ${whereSql}
       ORDER BY ${orderSql}
       LIMIT ? OFFSET ?`,
      [...params, limit, (page - 1) * limit],
    );
    const [{ total }] = await query(`SELECT COUNT(*) AS total FROM job_categories ${whereSql}`, params);
    return { rows, total };
  },

  async findCategoryById(id) {
    const rows = await query(
      'SELECT id, name, slug, description, created_at, updated_at FROM job_categories WHERE id = ? LIMIT 1',
      [id],
    );
    return rows[0] ?? null;
  },

  async createCategory({ name, slug, description }) {
    const res = await execute('INSERT INTO job_categories (name, slug, description) VALUES (?, ?, ?)', [
      name,
      slug,
      description ?? null,
    ]);
    return res.insertId;
  },

  async updateCategory(id, fields) {
    const allowed = ['name', 'slug', 'description'];
    const keys = allowed.filter((k) => fields[k] !== undefined);
    if (keys.length === 0) return;
    const sets = keys.map((k) => `${k} = ?`).join(', ');
    await execute(`UPDATE job_categories SET ${sets} WHERE id = ?`, [...keys.map((k) => fields[k]), id]);
  },

  async countJobsByCategory(id) {
    const [{ total }] = await query('SELECT COUNT(*) AS total FROM jobs WHERE category_id = ?', [id]);
    return total;
  },

  async deleteCategory(id) {
    const res = await execute('DELETE FROM job_categories WHERE id = ?', [id]);
    return res.affectedRows > 0;
  },

  async listSkills({ search }) {
    const where = search ? 'WHERE name LIKE ? OR slug LIKE ?' : '';
    const params = search ? [`%${search}%`, `%${search}%`] : [];
    return query(`SELECT id, name, slug, created_at, updated_at FROM skills ${where} ORDER BY name ASC`, params);
  },

  async findSkillById(id) {
    const rows = await query('SELECT id, name, slug, created_at, updated_at FROM skills WHERE id = ? LIMIT 1', [id]);
    return rows[0] ?? null;
  },

  async createSkill({ name, slug }) {
    const res = await execute('INSERT INTO skills (name, slug) VALUES (?, ?)', [name, slug]);
    return res.insertId;
  },
};
