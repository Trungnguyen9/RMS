import { query, execute } from '../../config/db.js';
import { buildSortClause } from '../../utils/queryHelpers.js';

const defaultDb = { query, execute };

const APP_SORT_MAP = {
  applied_at: 'a.applied_at',
  status: 'a.status',
  updated_at: 'a.updated_at',
};

const APP_SELECT = `
  a.id, a.company_id, a.job_id, a.candidate_profile_id, a.resume_id,
  a.resume_original_name, a.resume_file_path, a.resume_mime_type, a.resume_file_size,
  a.cover_letter, a.status, a.applied_at, a.created_at, a.updated_at,
  j.title AS job_title, j.status AS job_status, j.location AS job_location,
  c.name AS company_name, c.slug AS company_slug,
  cp.user_id AS candidate_user_id, cp.phone AS candidate_phone, cp.headline AS candidate_headline,
  u.name AS candidate_name, u.email AS candidate_email
`;

export const applicationsRepository = {
  async findByJobAndCandidate(jobId, candidateProfileId, db = defaultDb) {
    const rows = await db.query(
      'SELECT id FROM applications WHERE job_id = ? AND candidate_profile_id = ? LIMIT 1',
      [jobId, candidateProfileId],
    );
    return rows[0] ?? null;
  },

  async findById(id, db = defaultDb) {
    const rows = await db.query(
      `SELECT ${APP_SELECT}
       FROM applications a
       JOIN jobs j ON j.id = a.job_id
       JOIN companies c ON c.id = a.company_id
       JOIN candidate_profiles cp ON cp.id = a.candidate_profile_id
       JOIN users u ON u.id = cp.user_id
       WHERE a.id = ?
       LIMIT 1`,
      [id],
    );
    return rows[0] ?? null;
  },

  async findByIdForUpdate(id, db) {
    const rows = await db.query(
      `SELECT a.id, a.company_id, a.job_id, a.candidate_profile_id, a.status, cp.user_id AS candidate_user_id
       FROM applications a
       JOIN candidate_profiles cp ON cp.id = a.candidate_profile_id
       WHERE a.id = ?
       FOR UPDATE`,
      [id],
    );
    return rows[0] ?? null;
  },

  async findByCompanyAndId(companyId, applicationId, db = defaultDb) {
    const rows = await db.query(
      `SELECT ${APP_SELECT}
       FROM applications a
       JOIN jobs j ON j.id = a.job_id
       JOIN companies c ON c.id = a.company_id
       JOIN candidate_profiles cp ON cp.id = a.candidate_profile_id
       JOIN users u ON u.id = cp.user_id
       WHERE a.company_id = ? AND a.id = ?
       LIMIT 1`,
      [companyId, applicationId],
    );
    return rows[0] ?? null;
  },

  async create(data, db = defaultDb) {
    const res = await db.execute(
      `INSERT INTO applications (
        company_id, job_id, candidate_profile_id, resume_id,
        resume_original_name, resume_file_path, resume_mime_type, resume_file_size,
        cover_letter, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [
        data.companyId,
        data.jobId,
        data.candidateProfileId,
        data.resumeId,
        data.resumeOriginalName,
        data.resumeFilePath,
        data.resumeMimeType,
        data.resumeFileSize,
        data.coverLetter ?? null,
      ],
    );
    return res.insertId;
  },

  async updateStatus(applicationId, status, db = defaultDb) {
    await db.execute('UPDATE applications SET status = ? WHERE id = ?', [status, applicationId]);
  },

  async addStatusHistory({ applicationId, fromStatus, toStatus, changedByUserId, note }, db = defaultDb) {
    const res = await db.execute(
      `INSERT INTO application_status_histories (application_id, from_status, to_status, changed_by_user_id, note)
       VALUES (?, ?, ?, ?, ?)`,
      [applicationId, fromStatus ?? null, toStatus, changedByUserId, note ?? null],
    );
    return res.insertId;
  },

  async listStatusHistories(applicationId, db = defaultDb) {
    return db.query(
      `SELECT h.id, h.application_id, h.from_status, h.to_status, h.changed_by_user_id, h.note, h.created_at,
              u.name AS changed_by_name
       FROM application_status_histories h
       JOIN users u ON u.id = h.changed_by_user_id
       WHERE h.application_id = ?
       ORDER BY h.created_at ASC, h.id ASC`,
      [applicationId],
    );
  },

  async listByCandidateProfile(candidateProfileId, { page, limit, status, sortBy, sortOrder }) {
    const where = ['a.candidate_profile_id = ?'];
    const params = [candidateProfileId];
    if (status) {
      where.push('a.status = ?');
      params.push(status);
    }
    const whereSql = `WHERE ${where.join(' AND ')}`;
    const orderSql = buildSortClause(sortBy, sortOrder, APP_SORT_MAP, 'a.applied_at DESC, a.id DESC', 'a.id DESC');

    const rows = await query(
      `SELECT ${APP_SELECT}
       FROM applications a
       JOIN jobs j ON j.id = a.job_id
       JOIN companies c ON c.id = a.company_id
       JOIN candidate_profiles cp ON cp.id = a.candidate_profile_id
       JOIN users u ON u.id = cp.user_id
       ${whereSql}
       ORDER BY ${orderSql}
       LIMIT ? OFFSET ?`,
      [...params, limit, (page - 1) * limit],
    );
    const [{ total }] = await query(`SELECT COUNT(*) AS total FROM applications a ${whereSql}`, params);
    return { rows, total };
  },

  async listByCompany(companyId, { page, limit, search, status, job_id, sortBy, sortOrder }) {
    const where = ['a.company_id = ?'];
    const params = [companyId];
    if (search) {
      where.push('(u.name LIKE ? OR u.email LIKE ? OR j.title LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like);
    }
    if (status) {
      where.push('a.status = ?');
      params.push(status);
    }
    if (job_id) {
      where.push('a.job_id = ?');
      params.push(job_id);
    }
    const whereSql = `WHERE ${where.join(' AND ')}`;
    const orderSql = buildSortClause(sortBy, sortOrder, APP_SORT_MAP, 'a.applied_at DESC, a.id DESC', 'a.id DESC');

    const rows = await query(
      `SELECT ${APP_SELECT}
       FROM applications a
       JOIN jobs j ON j.id = a.job_id
       JOIN companies c ON c.id = a.company_id
       JOIN candidate_profiles cp ON cp.id = a.candidate_profile_id
       JOIN users u ON u.id = cp.user_id
       ${whereSql}
       ORDER BY ${orderSql}
       LIMIT ? OFFSET ?`,
      [...params, limit, (page - 1) * limit],
    );
    const [{ total }] = await query(
      `SELECT COUNT(*) AS total
       FROM applications a
       JOIN jobs j ON j.id = a.job_id
       JOIN candidate_profiles cp ON cp.id = a.candidate_profile_id
       JOIN users u ON u.id = cp.user_id
       ${whereSql}`,
      params,
    );
    return { rows, total };
  },

  async isUserAssignedInterviewerForApplication(userId, applicationId) {
    const rows = await query(
      `SELECT 1
       FROM interview_participants ip
       JOIN interviews i ON i.id = ip.interview_id
       JOIN company_memberships cm ON cm.id = ip.company_membership_id
       WHERE i.application_id = ? AND cm.user_id = ? AND cm.status = 'active'
       LIMIT 1`,
      [applicationId, userId],
    );
    return rows.length > 0;
  },
};
