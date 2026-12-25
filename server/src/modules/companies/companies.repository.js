import { query, execute } from '../../config/db.js';
import { buildSortClause } from '../../utils/queryHelpers.js';

const defaultDb = { query, execute };

const COMPANY_SORT_MAP = {
  created_at: 'created_at',
  name: 'name',
  status: 'status',
};

const MEMBER_SORT_MAP = {
  created_at: 'cm.created_at',
  name: 'u.name',
  status: 'cm.status',
};

export const companiesRepository = {
  async list({ page, limit, search, status, sortBy, sortOrder }) {
    const where = [];
    const params = [];
    if (search) {
      where.push('(name LIKE ? OR slug LIKE ? OR industry LIKE ? OR location LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }
    if (status) {
      where.push('status = ?');
      params.push(status);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const orderSql = buildSortClause(sortBy, sortOrder, COMPANY_SORT_MAP, 'created_at DESC, id DESC');

    const rows = await query(
      `SELECT id, name, slug, description, website, industry, location, status, created_at, updated_at
       FROM companies ${whereSql}
       ORDER BY ${orderSql}
       LIMIT ? OFFSET ?`,
      [...params, limit, (page - 1) * limit],
    );
    const [{ total }] = await query(`SELECT COUNT(*) AS total FROM companies ${whereSql}`, params);
    return { rows, total };
  },

  async findById(id, db = defaultDb) {
    const rows = await db.query(
      `SELECT id, name, slug, description, website, industry, location, status, created_at, updated_at
       FROM companies WHERE id = ? LIMIT 1`,
      [id],
    );
    return rows[0] ?? null;
  },

  async findBySlug(slug, db = defaultDb) {
    const rows = await db.query('SELECT id FROM companies WHERE slug = ? LIMIT 1', [slug]);
    return rows[0] ?? null;
  },

  async create({ name, slug, description, website, industry, location, status }, db = defaultDb) {
    const res = await db.execute(
      `INSERT INTO companies (name, slug, description, website, industry, location, status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [name, slug, description ?? null, website || null, industry ?? null, location ?? null, status],
    );
    return res.insertId;
  },

  async update(id, fields, db = defaultDb) {
    const allowed = ['name', 'description', 'website', 'industry', 'location', 'status'];
    const keys = allowed.filter((k) => fields[k] !== undefined);
    if (keys.length === 0) return;
    const sets = keys.map((k) => `${k} = ?`).join(', ');
    const values = keys.map((k) => (k === 'website' && fields[k] === '' ? null : fields[k]));
    await db.execute(`UPDATE companies SET ${sets} WHERE id = ?`, [...values, id]);
  },

  async listMemberships(companyId, { page, limit, search, status, role, sortBy, sortOrder }) {
    const where = ['cm.company_id = ?'];
    const params = [companyId];
    if (search) {
      where.push('(u.name LIKE ? OR u.email LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like);
    }
    if (status) {
      where.push('cm.status = ?');
      params.push(status);
    }
    if (role) {
      where.push(
        'EXISTS (SELECT 1 FROM company_membership_roles r2 WHERE r2.company_membership_id = cm.id AND r2.role = ?)',
      );
      params.push(role);
    }
    const whereSql = `WHERE ${where.join(' AND ')}`;
    const orderSql = buildSortClause(sortBy, sortOrder, MEMBER_SORT_MAP, 'cm.created_at DESC, cm.id DESC', 'cm.id DESC');

    const members = await query(
      `SELECT cm.id, cm.company_id, cm.user_id, cm.status, cm.created_at, cm.updated_at,
              u.name AS user_name, u.email AS user_email, u.status AS user_status
       FROM company_memberships cm
       JOIN users u ON u.id = cm.user_id
       ${whereSql}
       ORDER BY ${orderSql}
       LIMIT ? OFFSET ?`,
      [...params, limit, (page - 1) * limit],
    );
    const [{ total }] = await query(
      `SELECT COUNT(*) AS total FROM company_memberships cm JOIN users u ON u.id = cm.user_id ${whereSql}`,
      params,
    );

    if (members.length === 0) return { rows: [], total };

    const ids = members.map((m) => m.id);
    const roleRows = await query(
      `SELECT company_membership_id, role FROM company_membership_roles WHERE company_membership_id IN (?) ORDER BY role ASC`,
      [ids],
    );
    const roleMap = new Map();
    for (const r of roleRows) {
      if (!roleMap.has(r.company_membership_id)) roleMap.set(r.company_membership_id, []);
      roleMap.get(r.company_membership_id).push(r.role);
    }
    const rows = members.map((m) => ({ ...m, roles: roleMap.get(m.id) ?? [] }));
    return { rows, total };
  },

  async findMembershipById(companyId, membershipId, db = defaultDb) {
    const rows = await db.query(
      `SELECT cm.id, cm.company_id, cm.user_id, cm.status, cm.created_at, cm.updated_at,
              u.name AS user_name, u.email AS user_email, u.status AS user_status
       FROM company_memberships cm
       JOIN users u ON u.id = cm.user_id
       WHERE cm.company_id = ? AND cm.id = ?
       LIMIT 1`,
      [companyId, membershipId],
    );
    if (!rows[0]) return null;
    const roleRows = await db.query(
      'SELECT role FROM company_membership_roles WHERE company_membership_id = ? ORDER BY role ASC',
      [membershipId],
    );
    return { ...rows[0], roles: roleRows.map((r) => r.role) };
  },

  async findMembershipByUser(companyId, userId, db = defaultDb) {
    const rows = await db.query(
      'SELECT id FROM company_memberships WHERE company_id = ? AND user_id = ? LIMIT 1',
      [companyId, userId],
    );
    return rows[0] ?? null;
  },

  async createMembership(companyId, userId, db = defaultDb) {
    const res = await db.execute(
      'INSERT INTO company_memberships (company_id, user_id, status) VALUES (?, ?, ?)',
      [companyId, userId, 'active'],
    );
    return res.insertId;
  },

  async replaceMembershipRoles(membershipId, roles, db = defaultDb) {
    const uniqueRoles = [...new Set(roles)];
    await db.execute('DELETE FROM company_membership_roles WHERE company_membership_id = ?', [membershipId]);
    for (const role of uniqueRoles) {
      await db.execute(
        'INSERT INTO company_membership_roles (company_membership_id, role) VALUES (?, ?)',
        [membershipId, role],
      );
    }
  },

  async updateMembershipStatus(companyId, membershipId, status, db = defaultDb) {
    await db.execute('UPDATE company_memberships SET status = ? WHERE id = ? AND company_id = ?', [
      status,
      membershipId,
      companyId,
    ]);
  },

  async countActiveCompanyAdmins(companyId, excludeMembershipId = null, db = defaultDb) {
    const sql = excludeMembershipId
      ? `SELECT COUNT(*) AS total
         FROM company_memberships cm
         JOIN company_membership_roles cmr ON cmr.company_membership_id = cm.id
         WHERE cm.company_id = ? AND cm.status = 'active' AND cmr.role = 'company_admin' AND cm.id <> ?`
      : `SELECT COUNT(*) AS total
         FROM company_memberships cm
         JOIN company_membership_roles cmr ON cmr.company_membership_id = cm.id
         WHERE cm.company_id = ? AND cm.status = 'active' AND cmr.role = 'company_admin'`;
    const params = excludeMembershipId ? [companyId, excludeMembershipId] : [companyId];
    const [{ total }] = await db.query(sql, params);
    return total;
  },
};
