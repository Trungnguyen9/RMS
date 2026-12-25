import { query, execute } from '../../config/db.js';

export const emailRepository = {
  async createLog({
    companyId = null,
    eventType,
    recipientEmail,
    subject,
    relatedEntityType = null,
    relatedEntityId = null,
    status,
    providerMessageId = null,
    errorMessage = null,
    sentAt = null,
  }) {
    const res = await execute(
      `INSERT INTO email_logs (
        company_id, event_type, recipient_email, subject,
        related_entity_type, related_entity_id, status,
        provider_message_id, error_message, sent_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        companyId,
        eventType,
        recipientEmail,
        subject,
        relatedEntityType,
        relatedEntityId,
        status,
        providerMessageId,
        errorMessage,
        sentAt,
      ],
    );
    return res.insertId;
  },

  async list({ companyId = null, page, limit, event_type, status, filterCompanyId = null }) {
    const where = [];
    const params = [];

    if (companyId !== null) {
      where.push('e.company_id = ?');
      params.push(companyId);
    } else if (filterCompanyId) {
      where.push('e.company_id = ?');
      params.push(filterCompanyId);
    }
    if (event_type) {
      where.push('e.event_type = ?');
      params.push(event_type);
    }
    if (status) {
      where.push('e.status = ?');
      params.push(status);
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const rows = await query(
      `SELECT e.id, e.company_id, e.event_type, e.recipient_email, e.subject,
              e.related_entity_type, e.related_entity_id, e.status,
              e.provider_message_id, e.error_message, e.sent_at, e.created_at,
              c.name AS company_name
       FROM email_logs e
       LEFT JOIN companies c ON c.id = e.company_id
       ${whereSql}
       ORDER BY e.created_at DESC, e.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, (page - 1) * limit],
    );
    const [{ total }] = await query(`SELECT COUNT(*) AS total FROM email_logs e ${whereSql}`, params);
    return { rows, total };
  },
};
