import { query, execute } from '../../config/db.js';
import { buildSortClause } from '../../utils/queryHelpers.js';

const defaultDb = { query, execute };

const SORT_MAP = {
  created_at: 'o.created_at',
  sent_at: 'o.sent_at',
  expires_at: 'o.expires_at',
  status: 'o.status',
};

const OFFER_SELECT = `
  o.id, o.company_id, o.application_id, o.created_by_membership_id,
  o.offer_number, o.salary_amount, o.currency, o.start_date, o.expires_at,
  o.benefits, o.notes, o.status, o.sent_at, o.responded_at, o.response_note,
  o.created_at, o.updated_at,
  a.status AS application_status,
  j.id AS job_id, j.title AS job_title,
  c.name AS company_name,
  cp.user_id AS candidate_user_id,
  u.name AS candidate_name, u.email AS candidate_email,
  u_creator.email AS creator_email
`;

export const offersRepository = {
  async getNextOfferNumber(applicationId, db = defaultDb) {
    const [{ maxNum }] = await db.query(
      'SELECT COALESCE(MAX(offer_number), 0) AS maxNum FROM offers WHERE application_id = ?',
      [applicationId],
    );
    return Number(maxNum) + 1;
  },

  async hasActiveSentOffer(applicationId, excludeOfferId = null, db = defaultDb) {
    const sql = excludeOfferId
      ? "SELECT id FROM offers WHERE application_id = ? AND status = 'sent' AND id <> ? LIMIT 1"
      : "SELECT id FROM offers WHERE application_id = ? AND status = 'sent' LIMIT 1";
    const params = excludeOfferId ? [applicationId, excludeOfferId] : [applicationId];
    const rows = await db.query(sql, params);
    return rows.length > 0;
  },

  async create(data, db = defaultDb) {
    const res = await db.execute(
      `INSERT INTO offers (
        company_id, application_id, created_by_membership_id, offer_number,
        salary_amount, currency, start_date, expires_at, benefits, notes, status, sent_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.companyId,
        data.applicationId,
        data.createdByMembershipId,
        data.offerNumber,
        data.salaryAmount,
        data.currency,
        data.startDate,
        new Date(data.expiresAt),
        data.benefits ?? null,
        data.notes ?? null,
        data.status,
        data.sentAt ?? null,
      ],
    );
    return res.insertId;
  },

  async findById(offerId, db = defaultDb) {
    const rows = await db.query(
      `SELECT ${OFFER_SELECT}
       FROM offers o
       JOIN applications a ON a.id = o.application_id
       JOIN jobs j ON j.id = a.job_id
       JOIN companies c ON c.id = o.company_id
       JOIN candidate_profiles cp ON cp.id = a.candidate_profile_id
       JOIN users u ON u.id = cp.user_id
       JOIN company_memberships cm_creator ON cm_creator.id = o.created_by_membership_id
       JOIN users u_creator ON u_creator.id = cm_creator.user_id
       WHERE o.id = ?
       LIMIT 1`,
      [offerId],
    );
    return rows[0] ?? null;
  },

  async findByCompanyAndId(companyId, offerId, db = defaultDb) {
    const rows = await db.query(
      `SELECT ${OFFER_SELECT}
       FROM offers o
       JOIN applications a ON a.id = o.application_id
       JOIN jobs j ON j.id = a.job_id
       JOIN companies c ON c.id = o.company_id
       JOIN candidate_profiles cp ON cp.id = a.candidate_profile_id
       JOIN users u ON u.id = cp.user_id
       JOIN company_memberships cm_creator ON cm_creator.id = o.created_by_membership_id
       JOIN users u_creator ON u_creator.id = cm_creator.user_id
       WHERE o.company_id = ? AND o.id = ?
       LIMIT 1`,
      [companyId, offerId],
    );
    return rows[0] ?? null;
  },

  async listByCompany(companyId, { page, limit, status, application_id, sortBy, sortOrder }) {
    const where = ['o.company_id = ?'];
    const params = [companyId];
    if (status) {
      where.push('o.status = ?');
      params.push(status);
    }
    if (application_id) {
      where.push('o.application_id = ?');
      params.push(application_id);
    }
    const whereSql = `WHERE ${where.join(' AND ')}`;
    const orderSql = buildSortClause(sortBy, sortOrder, SORT_MAP, 'o.created_at DESC, o.id DESC', 'o.id DESC');

    const rows = await query(
      `SELECT ${OFFER_SELECT}
       FROM offers o
       JOIN applications a ON a.id = o.application_id
       JOIN jobs j ON j.id = a.job_id
       JOIN companies c ON c.id = o.company_id
       JOIN candidate_profiles cp ON cp.id = a.candidate_profile_id
       JOIN users u ON u.id = cp.user_id
       JOIN company_memberships cm_creator ON cm_creator.id = o.created_by_membership_id
       JOIN users u_creator ON u_creator.id = cm_creator.user_id
       ${whereSql}
       ORDER BY ${orderSql}
       LIMIT ? OFFSET ?`,
      [...params, limit, (page - 1) * limit],
    );
    const [{ total }] = await query(`SELECT COUNT(*) AS total FROM offers o ${whereSql}`, params);
    return { rows, total };
  },

  async listForCandidate(userId, { page, limit, status }) {
    const where = ['cp.user_id = ?', "o.status <> 'draft'"];
    const params = [userId];
    if (status) {
      where.push('o.status = ?');
      params.push(status);
    }
    const whereSql = `WHERE ${where.join(' AND ')}`;
    const rows = await query(
      `SELECT ${OFFER_SELECT}
       FROM offers o
       JOIN applications a ON a.id = o.application_id
       JOIN jobs j ON j.id = a.job_id
       JOIN companies c ON c.id = o.company_id
       JOIN candidate_profiles cp ON cp.id = a.candidate_profile_id
       JOIN users u ON u.id = cp.user_id
       JOIN company_memberships cm_creator ON cm_creator.id = o.created_by_membership_id
       JOIN users u_creator ON u_creator.id = cm_creator.user_id
       ${whereSql}
       ORDER BY o.created_at DESC, o.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, (page - 1) * limit],
    );
    const [{ total }] = await query(
      `SELECT COUNT(*) AS total
       FROM offers o
       JOIN applications a ON a.id = o.application_id
       JOIN candidate_profiles cp ON cp.id = a.candidate_profile_id
       ${whereSql}`,
      params,
    );
    return { rows, total };
  },

  async markSent(offerId, db = defaultDb) {
    await db.execute("UPDATE offers SET status = 'sent', sent_at = NOW() WHERE id = ?", [offerId]);
  },

  async markStatus(offerId, status, responseNote = null, setRespondedAt = false, db = defaultDb) {
    if (setRespondedAt) {
      await db.execute(
        'UPDATE offers SET status = ?, responded_at = NOW(), response_note = ? WHERE id = ?',
        [status, responseNote ?? null, offerId],
      );
    } else {
      await db.execute('UPDATE offers SET status = ? WHERE id = ?', [status, offerId]);
    }
  },

  async supersedeOtherOffers(applicationId, acceptedOfferId, db = defaultDb) {
    await db.execute(
      `UPDATE offers
       SET status = 'superseded'
       WHERE application_id = ? AND id <> ? AND status IN ('draft', 'sent')`,
      [applicationId, acceptedOfferId],
    );
  },
};

