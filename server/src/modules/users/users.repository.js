import { query, execute } from '../../config/db.js';

const defaultDb = { query, execute };
const COLUMNS = 'id, email, password_hash, name, status, created_at, updated_at';

export const usersRepository = {
  async findByEmail(email, db = defaultDb) {
    const rows = await db.query(`SELECT ${COLUMNS} FROM users WHERE email = ? LIMIT 1`, [email]);
    return rows[0] ?? null;
  },

  async findById(id, db = defaultDb) {
    const rows = await db.query(`SELECT ${COLUMNS} FROM users WHERE id = ? LIMIT 1`, [id]);
    return rows[0] ?? null;
  },

  /** @returns {Promise<number>} insertId */
  async create({ email, passwordHash, name }, db = defaultDb) {
    const result = await db.execute(
      'INSERT INTO users (email, password_hash, name, status) VALUES (?, ?, ?, ?)',
      [email, passwordHash, name, 'active'],
    );
    return result.insertId;
  },

  async addGlobalRole(userId, role, db = defaultDb) {
    await db.execute('INSERT IGNORE INTO user_roles (user_id, role) VALUES (?, ?)', [userId, role]);
  },

  async findRolesByUserId(userId, db = defaultDb) {
    const rows = await db.query('SELECT role FROM user_roles WHERE user_id = ? ORDER BY role ASC', [userId]);
    return rows.map((r) => r.role);
  },

  async findActiveMembershipsByUserId(userId, db = defaultDb) {
    const rows = await db.query(
      `SELECT
         cm.id,
         cm.company_id,
         cm.status,
         c.name AS company_name,
         c.slug AS company_slug,
         c.status AS company_status,
         cmr.role AS company_role
       FROM company_memberships cm
       JOIN companies c ON c.id = cm.company_id
       LEFT JOIN company_membership_roles cmr ON cmr.company_membership_id = cm.id
       WHERE cm.user_id = ? AND cm.status = 'active'
       ORDER BY cm.company_id ASC, cmr.role ASC`,
      [userId],
    );
    const map = new Map();
    for (const r of rows) {
      if (!map.has(r.id)) {
        map.set(r.id, {
          id: r.id,
          company_id: r.company_id,
          company_name: r.company_name,
          company_slug: r.company_slug,
          company_status: r.company_status,
          status: r.status,
          roles: [],
        });
      }
      if (r.company_role) map.get(r.id).roles.push(r.company_role);
    }
    return Array.from(map.values());
  },

  async findMembershipWithRoles(userId, companyId, db = defaultDb) {
    const rows = await db.query(
      `SELECT
         cm.id,
         cm.company_id,
         cm.user_id,
         cm.status,
         c.status AS company_status,
         cmr.role AS company_role
       FROM company_memberships cm
       JOIN companies c ON c.id = cm.company_id
       LEFT JOIN company_membership_roles cmr ON cmr.company_membership_id = cm.id
       WHERE cm.user_id = ? AND cm.company_id = ?
       ORDER BY cmr.role ASC`,
      [userId, companyId],
    );
    if (rows.length === 0) return null;
    return {
      id: rows[0].id,
      companyId: rows[0].company_id,
      userId: rows[0].user_id,
      status: rows[0].status,
      companyStatus: rows[0].company_status,
      roles: rows.filter((r) => r.company_role).map((r) => r.company_role),
    };
  },
};
