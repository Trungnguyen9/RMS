import { query, execute } from '../../config/db.js';
import { buildSortClause } from '../../utils/queryHelpers.js';

const defaultDb = { query, execute };

const PUBLIC_SORT_MAP = {
  published_at: 'j.published_at',
  created_at: 'j.created_at',
  salary_max: 'j.salary_max',
  title: 'j.title',
};

const COMPANY_SORT_MAP = {
  created_at: 'j.created_at',
  published_at: 'j.published_at',
  title: 'j.title',
  status: 'j.status',
};

const JOB_SELECT = `
  j.id, j.company_id, j.category_id, j.created_by_membership_id,
  j.title, j.slug, j.description, j.requirements, j.location,
  j.employment_type, j.work_mode, j.salary_min, j.salary_max, j.currency,
  j.status, j.published_at, j.closed_at, j.created_at, j.updated_at,
  c.name AS company_name, c.slug AS company_slug, c.location AS company_location,
  jc.name AS category_name, jc.slug AS category_slug
`;

async function attachSkills(jobs, db = defaultDb) {
  if (jobs.length === 0) return [];
  const ids = jobs.map((j) => j.id);
  const skillRows = await db.query(
    `SELECT js.job_id, s.id, s.name, s.slug
     FROM job_skills js
     JOIN skills s ON s.id = js.skill_id
     WHERE js.job_id IN (?)
     ORDER BY s.name ASC`,
    [ids],
  );
  const map = new Map();
  for (const r of skillRows) {
    if (!map.has(r.job_id)) map.set(r.job_id, []);
    map.get(r.job_id).push({ id: r.id, name: r.name, slug: r.slug });
  }
  return jobs.map((j) => ({ ...j, skills: map.get(j.id) ?? [] }));
}

export const jobsRepository = {
  async listPublic({ page, limit, search, category_id, skill_id, company_id, location, employment_type, work_mode, sortBy, sortOrder }) {
    const where = ["j.status = 'open'", "c.status = 'active'"];
    const params = [];

    if (search) {
      where.push('(j.title LIKE ? OR j.description LIKE ? OR c.name LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like);
    }
    if (category_id) {
      where.push('j.category_id = ?');
      params.push(category_id);
    }
    if (company_id) {
      where.push('j.company_id = ?');
      params.push(company_id);
    }
    if (location) {
      where.push('j.location LIKE ?');
      params.push(`%${location}%`);
    }
    if (employment_type) {
      where.push('j.employment_type = ?');
      params.push(employment_type);
    }
    if (work_mode) {
      where.push('j.work_mode = ?');
      params.push(work_mode);
    }
    if (skill_id) {
      where.push('EXISTS (SELECT 1 FROM job_skills js2 WHERE js2.job_id = j.id AND js2.skill_id = ?)');
      params.push(skill_id);
    }

    const whereSql = `WHERE ${where.join(' AND ')}`;
    const orderSql = buildSortClause(sortBy, sortOrder, PUBLIC_SORT_MAP, 'j.published_at DESC, j.id DESC', 'j.id DESC');

    const rows = await query(
      `SELECT ${JOB_SELECT}
       FROM jobs j
       JOIN companies c ON c.id = j.company_id
       JOIN job_categories jc ON jc.id = j.category_id
       ${whereSql}
       ORDER BY ${orderSql}
       LIMIT ? OFFSET ?`,
      [...params, limit, (page - 1) * limit],
    );
    const [{ total }] = await query(
      `SELECT COUNT(*) AS total
       FROM jobs j
       JOIN companies c ON c.id = j.company_id
       ${whereSql}`,
      params,
    );
    return { rows: await attachSkills(rows), total };
  },

  async findPublicById(id) {
    const rows = await query(
      `SELECT ${JOB_SELECT}
       FROM jobs j
       JOIN companies c ON c.id = j.company_id
       JOIN job_categories jc ON jc.id = j.category_id
       WHERE j.id = ? AND j.status = 'open' AND c.status = 'active'
       LIMIT 1`,
      [id],
    );
    if (!rows[0]) return null;
    return (await attachSkills(rows))[0];
  },

  async listByCompany(companyId, { page, limit, search, status, category_id, sortBy, sortOrder }) {
    const where = ['j.company_id = ?'];
    const params = [companyId];
    if (search) {
      where.push('(j.title LIKE ? OR j.location LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like);
    }
    if (status) {
      where.push('j.status = ?');
      params.push(status);
    }
    if (category_id) {
      where.push('j.category_id = ?');
      params.push(category_id);
    }
    const whereSql = `WHERE ${where.join(' AND ')}`;
    const orderSql = buildSortClause(sortBy, sortOrder, COMPANY_SORT_MAP, 'j.created_at DESC, j.id DESC', 'j.id DESC');

    const rows = await query(
      `SELECT ${JOB_SELECT},
              (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.id) AS applications_count
       FROM jobs j
       JOIN companies c ON c.id = j.company_id
       JOIN job_categories jc ON jc.id = j.category_id
       ${whereSql}
       ORDER BY ${orderSql}
       LIMIT ? OFFSET ?`,
      [...params, limit, (page - 1) * limit],
    );
    const [{ total }] = await query(`SELECT COUNT(*) AS total FROM jobs j ${whereSql}`, params);
    return { rows: await attachSkills(rows), total };
  },

  async findByCompanyAndId(companyId, jobId, db = defaultDb) {
    const rows = await db.query(
      `SELECT ${JOB_SELECT}
       FROM jobs j
       JOIN companies c ON c.id = j.company_id
       JOIN job_categories jc ON jc.id = j.category_id
       WHERE j.company_id = ? AND j.id = ?
       LIMIT 1`,
      [companyId, jobId],
    );
    if (!rows[0]) return null;
    return (await attachSkills(rows, db))[0];
  },

  async findByIdRaw(jobId, db = defaultDb) {
    const rows = await db.query(
      `SELECT j.id, j.company_id, j.title, j.status, c.status AS company_status, c.name AS company_name
       FROM jobs j
       JOIN companies c ON c.id = j.company_id
       WHERE j.id = ? LIMIT 1`,
      [jobId],
    );
    return rows[0] ?? null;
  },

  async create(companyId, membershipId, data, db = defaultDb) {
    const now = new Date();
    const publishedAt = data.status === 'open' ? now : null;
    const closedAt = data.status === 'closed' ? now : null;
    const res = await db.execute(
      `INSERT INTO jobs (
        company_id, category_id, created_by_membership_id, title, slug, description, requirements,
        location, employment_type, work_mode, salary_min, salary_max, currency, status, published_at, closed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        companyId,
        data.category_id,
        membershipId,
        data.title,
        data.slug,
        data.description,
        data.requirements ?? null,
        data.location ?? null,
        data.employment_type,
        data.work_mode,
        data.salary_min ?? null,
        data.salary_max ?? null,
        data.currency,
        data.status,
        publishedAt,
        closedAt,
      ],
    );
    return res.insertId;
  },

  async update(companyId, jobId, fields, db = defaultDb) {
    const allowed = [
      'category_id',
      'title',
      'description',
      'requirements',
      'location',
      'employment_type',
      'work_mode',
      'salary_min',
      'salary_max',
      'currency',
      'status',
      'published_at',
      'closed_at',
    ];
    const keys = allowed.filter((k) => fields[k] !== undefined);
    if (keys.length === 0) return;
    const sets = keys.map((k) => `${k} = ?`).join(', ');
    await db.execute(`UPDATE jobs SET ${sets} WHERE id = ? AND company_id = ?`, [
      ...keys.map((k) => fields[k]),
      jobId,
      companyId,
    ]);
  },

  async replaceSkills(jobId, skillIds, db = defaultDb) {
    const uniqueIds = [...new Set(skillIds)];
    await db.execute('DELETE FROM job_skills WHERE job_id = ?', [jobId]);
    for (const skillId of uniqueIds) {
      await db.execute('INSERT INTO job_skills (job_id, skill_id) VALUES (?, ?)', [jobId, skillId]);
    }
  },

  async countApplications(jobId, db = defaultDb) {
    const [{ total }] = await db.query('SELECT COUNT(*) AS total FROM applications WHERE job_id = ?', [jobId]);
    return total;
  },

  async hardDelete(companyId, jobId, db = defaultDb) {
    const res = await db.execute('DELETE FROM jobs WHERE id = ? AND company_id = ?', [jobId, companyId]);
    return res.affectedRows > 0;
  },
};
