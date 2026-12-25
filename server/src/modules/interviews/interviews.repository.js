import { query, execute } from '../../config/db.js';
import { buildSortClause } from '../../utils/queryHelpers.js';

const defaultDb = { query, execute };

const SORT_MAP = {
  scheduled_at: 'i.scheduled_at',
  created_at: 'i.created_at',
  status: 'i.status',
};

const INTERVIEW_SELECT = `
  i.id, i.company_id, i.application_id, i.scheduled_by_membership_id,
  i.round_number, i.title, i.scheduled_at, i.duration_minutes,
  i.mode, i.location_or_link, i.notes, i.status, i.created_at, i.updated_at,
  a.status AS application_status,
  j.id AS job_id, j.title AS job_title,
  c.name AS company_name,
  cp.user_id AS candidate_user_id,
  u.name AS candidate_name, u.email AS candidate_email
`;

export const interviewsRepository = {
  async getNextRoundNumber(applicationId, db = defaultDb) {
    const [{ maxRound }] = await db.query(
      'SELECT COALESCE(MAX(round_number), 0) AS maxRound FROM interviews WHERE application_id = ?',
      [applicationId],
    );
    return Number(maxRound) + 1;
  },

  async create(data, db = defaultDb) {
    const res = await db.execute(
      `INSERT INTO interviews (
        company_id, application_id, scheduled_by_membership_id, round_number, title,
        scheduled_at, duration_minutes, mode, location_or_link, notes, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'scheduled')`,
      [
        data.companyId,
        data.applicationId,
        data.scheduledByMembershipId,
        data.roundNumber,
        data.title,
        new Date(data.scheduledAt),
        data.durationMinutes,
        data.mode,
        data.locationOrLink ?? null,
        data.notes ?? null,
      ],
    );
    return res.insertId;
  },

  async addParticipant({ companyId, interviewId, companyMembershipId, participantRole }, db = defaultDb) {
    const res = await db.execute(
      `INSERT INTO interview_participants (company_id, interview_id, company_membership_id, participant_role)
       VALUES (?, ?, ?, ?)`,
      [companyId, interviewId, companyMembershipId, participantRole],
    );
    return res.insertId;
  },

  async listParticipants(interviewId, db = defaultDb) {
    return db.query(
      `SELECT ip.id, ip.company_id, ip.interview_id, ip.company_membership_id, ip.participant_role,
              cm.user_id, u.name AS interviewer_name, u.email AS interviewer_email,
              f.id AS feedback_id, f.rating, f.recommendation, f.submitted_at
       FROM interview_participants ip
       JOIN company_memberships cm ON cm.id = ip.company_membership_id
       JOIN users u ON u.id = cm.user_id
       LEFT JOIN interview_feedback f ON f.interview_participant_id = ip.id
       WHERE ip.interview_id = ?
       ORDER BY ip.id ASC`,
      [interviewId],
    );
  },

  async findById(interviewId, db = defaultDb) {
    const rows = await db.query(
      `SELECT ${INTERVIEW_SELECT}
       FROM interviews i
       JOIN applications a ON a.id = i.application_id
       JOIN jobs j ON j.id = a.job_id
       JOIN companies c ON c.id = i.company_id
       JOIN candidate_profiles cp ON cp.id = a.candidate_profile_id
       JOIN users u ON u.id = cp.user_id
       WHERE i.id = ?
       LIMIT 1`,
      [interviewId],
    );
    return rows[0] ?? null;
  },

  async findByCompanyAndId(companyId, interviewId, db = defaultDb) {
    const rows = await db.query(
      `SELECT ${INTERVIEW_SELECT}
       FROM interviews i
       JOIN applications a ON a.id = i.application_id
       JOIN jobs j ON j.id = a.job_id
       JOIN companies c ON c.id = i.company_id
       JOIN candidate_profiles cp ON cp.id = a.candidate_profile_id
       JOIN users u ON u.id = cp.user_id
       WHERE i.company_id = ? AND i.id = ?
       LIMIT 1`,
      [companyId, interviewId],
    );
    return rows[0] ?? null;
  },

  async listByCompany(companyId, { page, limit, status, application_id, sortBy, sortOrder }) {
    const where = ['i.company_id = ?'];
    const params = [companyId];
    if (status) {
      where.push('i.status = ?');
      params.push(status);
    }
    if (application_id) {
      where.push('i.application_id = ?');
      params.push(application_id);
    }
    const whereSql = `WHERE ${where.join(' AND ')}`;
    const orderSql = buildSortClause(sortBy, sortOrder, SORT_MAP, 'i.scheduled_at DESC, i.id DESC', 'i.id DESC');

    const rows = await query(
      `SELECT ${INTERVIEW_SELECT}
       FROM interviews i
       JOIN applications a ON a.id = i.application_id
       JOIN jobs j ON j.id = a.job_id
       JOIN companies c ON c.id = i.company_id
       JOIN candidate_profiles cp ON cp.id = a.candidate_profile_id
       JOIN users u ON u.id = cp.user_id
       ${whereSql}
       ORDER BY ${orderSql}
       LIMIT ? OFFSET ?`,
      [...params, limit, (page - 1) * limit],
    );
    const [{ total }] = await query(`SELECT COUNT(*) AS total FROM interviews i ${whereSql}`, params);
    return { rows, total };
  },

  async listForInterviewer(userId, { page, limit, status, sortBy, sortOrder }) {
    const where = ['cm.user_id = ?', "cm.status = 'active'"];
    const params = [userId];
    if (status) {
      where.push('i.status = ?');
      params.push(status);
    }
    const whereSql = `WHERE ${where.join(' AND ')}`;
    const orderSql = buildSortClause(sortBy, sortOrder, SORT_MAP, 'i.scheduled_at ASC, i.id ASC', 'i.id ASC');

    const rows = await query(
      `SELECT ${INTERVIEW_SELECT},
              ip.id AS my_participant_id, ip.participant_role AS my_participant_role,
              f.id AS my_feedback_id, f.rating AS my_rating, f.recommendation AS my_recommendation
       FROM interview_participants ip
       JOIN company_memberships cm ON cm.id = ip.company_membership_id
       JOIN interviews i ON i.id = ip.interview_id
       JOIN applications a ON a.id = i.application_id
       JOIN jobs j ON j.id = a.job_id
       JOIN companies c ON c.id = i.company_id
       JOIN candidate_profiles cp ON cp.id = a.candidate_profile_id
       JOIN users u ON u.id = cp.user_id
       LEFT JOIN interview_feedback f ON f.interview_participant_id = ip.id
       ${whereSql}
       ORDER BY ${orderSql}
       LIMIT ? OFFSET ?`,
      [...params, limit, (page - 1) * limit],
    );
    const [{ total }] = await query(
      `SELECT COUNT(*) AS total
       FROM interview_participants ip
       JOIN company_memberships cm ON cm.id = ip.company_membership_id
       JOIN interviews i ON i.id = ip.interview_id
       ${whereSql}`,
      params,
    );
    return { rows, total };
  },

  async listForCandidate(userId, { page, limit, status }) {
    const where = ['cp.user_id = ?'];
    const params = [userId];
    if (status) {
      where.push('i.status = ?');
      params.push(status);
    }
    const whereSql = `WHERE ${where.join(' AND ')}`;
    const rows = await query(
      `SELECT ${INTERVIEW_SELECT}
       FROM interviews i
       JOIN applications a ON a.id = i.application_id
       JOIN jobs j ON j.id = a.job_id
       JOIN companies c ON c.id = i.company_id
       JOIN candidate_profiles cp ON cp.id = a.candidate_profile_id
       JOIN users u ON u.id = cp.user_id
       ${whereSql}
       ORDER BY i.scheduled_at DESC, i.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, (page - 1) * limit],
    );
    const [{ total }] = await query(
      `SELECT COUNT(*) AS total
       FROM interviews i
       JOIN applications a ON a.id = i.application_id
       JOIN candidate_profiles cp ON cp.id = a.candidate_profile_id
       ${whereSql}`,
      params,
    );
    return { rows, total };
  },

  async update(companyId, interviewId, fields, db = defaultDb) {
    const allowed = ['title', 'scheduled_at', 'duration_minutes', 'mode', 'location_or_link', 'notes', 'status'];
    const keys = allowed.filter((k) => fields[k] !== undefined);
    if (keys.length === 0) return;
    const sets = keys.map((k) => `${k} = ?`).join(', ');
    const values = keys.map((k) => (k === 'scheduled_at' ? new Date(fields[k]) : fields[k]));
    await db.execute(`UPDATE interviews SET ${sets} WHERE id = ? AND company_id = ?`, [
      ...values,
      interviewId,
      companyId,
    ]);
  },

  async findActiveParticipantForUser(interviewId, userId, db = defaultDb) {
    const rows = await db.query(
      `SELECT ip.id, ip.company_id, ip.interview_id, ip.company_membership_id, ip.participant_role
       FROM interview_participants ip
       JOIN company_memberships cm ON cm.id = ip.company_membership_id
       WHERE ip.interview_id = ? AND cm.user_id = ? AND cm.status = 'active'
       LIMIT 1`,
      [interviewId, userId],
    );
    return rows[0] ?? null;
  },

  async findFeedbackByParticipantId(participantId, db = defaultDb) {
    const rows = await db.query(
      'SELECT id FROM interview_feedback WHERE interview_participant_id = ? LIMIT 1',
      [participantId],
    );
    return rows[0] ?? null;
  },

  async createFeedback(participantId, data, db = defaultDb) {
    const res = await db.execute(
      `INSERT INTO interview_feedback (interview_participant_id, rating, recommendation, strengths, weaknesses, comments)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        participantId,
        data.rating,
        data.recommendation,
        data.strengths ?? null,
        data.weaknesses ?? null,
        data.comments,
      ],
    );
    return res.insertId;
  },

  async listFeedbackByInterview(interviewId, db = defaultDb) {
    return db.query(
      `SELECT f.id, f.interview_participant_id, f.rating, f.recommendation, f.strengths, f.weaknesses, f.comments, f.submitted_at,
              ip.participant_role, u.id AS interviewer_user_id, u.name AS interviewer_name, u.email AS interviewer_email
       FROM interview_feedback f
       JOIN interview_participants ip ON ip.id = f.interview_participant_id
       JOIN company_memberships cm ON cm.id = ip.company_membership_id
       JOIN users u ON u.id = cm.user_id
       WHERE ip.interview_id = ?
       ORDER BY f.submitted_at ASC`,
      [interviewId],
    );
  },

  async findActiveCompanyMembershipsByIds(companyId, membershipIds, db = defaultDb) {
    if (membershipIds.length === 0) return [];
    return db.query(
      `SELECT cm.id, cm.company_id, cm.status
       FROM company_memberships cm
       WHERE cm.company_id = ? AND cm.id IN (?) AND cm.status = 'active'`,
      [companyId, membershipIds],
    );
  },
};
