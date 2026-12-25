import { query } from '../../config/db.js';

export const dashboardRepository = {
  async getCompanyStats(companyId) {
    const [jobCounts] = await query(
      `SELECT
         COUNT(*) AS total_jobs,
         SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS open_jobs,
         SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) AS draft_jobs,
         SUM(CASE WHEN status = 'closed' THEN 1 ELSE 0 END) AS closed_jobs
       FROM jobs
       WHERE company_id = ?`,
      [companyId],
    );

    const [appTotal] = await query('SELECT COUNT(*) AS total_applications FROM applications WHERE company_id = ?', [
      companyId,
    ]);

    const appsByStatus = await query(
      `SELECT status, COUNT(*) AS count
       FROM applications
       WHERE company_id = ?
       GROUP BY status
       ORDER BY count DESC`,
      [companyId],
    );

    const appsByDay = await query(
      `SELECT DATE_FORMAT(applied_at, '%Y-%m-%d') AS day, COUNT(*) AS count
       FROM applications
       WHERE company_id = ? AND applied_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 14 DAY)
       GROUP BY DATE_FORMAT(applied_at, '%Y-%m-%d')
       ORDER BY day ASC`,
      [companyId],
    );

    const [interviewCounts] = await query(
      `SELECT
         SUM(CASE WHEN status = 'scheduled' AND scheduled_at >= UTC_TIMESTAMP() THEN 1 ELSE 0 END) AS upcoming_interviews,
         SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed_interviews
       FROM interviews
       WHERE company_id = ?`,
      [companyId],
    );

    const upcomingList = await query(
      `SELECT i.id, i.title, i.scheduled_at, i.mode, i.status, j.title AS job_title, u.name AS candidate_name
       FROM interviews i
       JOIN applications a ON a.id = i.application_id
       JOIN jobs j ON j.id = a.job_id
       JOIN candidate_profiles cp ON cp.id = a.candidate_profile_id
       JOIN users u ON u.id = cp.user_id
       WHERE i.company_id = ? AND i.status = 'scheduled' AND i.scheduled_at >= UTC_TIMESTAMP()
       ORDER BY i.scheduled_at ASC
       LIMIT 5`,
      [companyId],
    );

    const [offerCounts] = await query(
      `SELECT
         SUM(CASE WHEN status <> 'draft' THEN 1 ELSE 0 END) AS offers_sent,
         SUM(CASE WHEN status = 'accepted' THEN 1 ELSE 0 END) AS offers_accepted
       FROM offers
       WHERE company_id = ?`,
      [companyId],
    );

    const offersSent = Number(offerCounts?.offers_sent || 0);
    const offersAccepted = Number(offerCounts?.offers_accepted || 0);
    const offerAcceptanceRate = offersSent > 0 ? Number(((offersAccepted / offersSent) * 100).toFixed(1)) : 0;

    return {
      total_jobs: Number(jobCounts?.total_jobs || 0),
      open_jobs: Number(jobCounts?.open_jobs || 0),
      draft_jobs: Number(jobCounts?.draft_jobs || 0),
      closed_jobs: Number(jobCounts?.closed_jobs || 0),
      total_applications: Number(appTotal?.total_applications || 0),
      applications_by_status: appsByStatus.map((r) => ({ status: r.status, count: Number(r.count) })),
      new_applications_over_time: appsByDay.map((r) => ({ day: r.day, count: Number(r.count) })),
      upcoming_interviews_count: Number(interviewCounts?.upcoming_interviews || 0),
      completed_interviews_count: Number(interviewCounts?.completed_interviews || 0),
      upcoming_interviews: upcomingList,
      offers_sent: offersSent,
      offers_accepted: offersAccepted,
      offer_acceptance_rate: offerAcceptanceRate,
    };
  },

  async getPlatformStats() {
    const [companyCounts] = await query(
      `SELECT
         COUNT(*) AS total_companies,
         SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active_companies
       FROM companies`,
    );
    const [userCounts] = await query('SELECT COUNT(*) AS total_users FROM users');
    const [jobCounts] = await query(
      `SELECT
         COUNT(*) AS total_jobs,
         SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS open_jobs
       FROM jobs`,
    );
    const [appTotal] = await query('SELECT COUNT(*) AS total_applications FROM applications');
    const appsByStatus = await query(
      `SELECT status, COUNT(*) AS count
       FROM applications
       GROUP BY status
       ORDER BY count DESC`,
    );
    const appsByDay = await query(
      `SELECT DATE_FORMAT(applied_at, '%Y-%m-%d') AS day, COUNT(*) AS count
       FROM applications
       WHERE applied_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 14 DAY)
       GROUP BY DATE_FORMAT(applied_at, '%Y-%m-%d')
       ORDER BY day ASC`,
    );
    const [interviewCounts] = await query(
      `SELECT
         SUM(CASE WHEN status = 'scheduled' AND scheduled_at >= UTC_TIMESTAMP() THEN 1 ELSE 0 END) AS upcoming_interviews,
         SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed_interviews
       FROM interviews`,
    );
    const [offerCounts] = await query(
      `SELECT
         SUM(CASE WHEN status <> 'draft' THEN 1 ELSE 0 END) AS offers_sent,
         SUM(CASE WHEN status = 'accepted' THEN 1 ELSE 0 END) AS offers_accepted
       FROM offers`,
    );
    const [emailCounts] = await query(
      `SELECT
         SUM(CASE WHEN status = 'sent' THEN 1 ELSE 0 END) AS emails_sent,
         SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS emails_failed
       FROM email_logs`,
    );

    const offersSent = Number(offerCounts?.offers_sent || 0);
    const offersAccepted = Number(offerCounts?.offers_accepted || 0);
    const offerAcceptanceRate = offersSent > 0 ? Number(((offersAccepted / offersSent) * 100).toFixed(1)) : 0;

    return {
      total_companies: Number(companyCounts?.total_companies || 0),
      active_companies: Number(companyCounts?.active_companies || 0),
      total_users: Number(userCounts?.total_users || 0),
      total_jobs: Number(jobCounts?.total_jobs || 0),
      open_jobs: Number(jobCounts?.open_jobs || 0),
      total_applications: Number(appTotal?.total_applications || 0),
      applications_by_status: appsByStatus.map((r) => ({ status: r.status, count: Number(r.count) })),
      new_applications_over_time: appsByDay.map((r) => ({ day: r.day, count: Number(r.count) })),
      upcoming_interviews_count: Number(interviewCounts?.upcoming_interviews || 0),
      completed_interviews_count: Number(interviewCounts?.completed_interviews || 0),
      offers_sent: offersSent,
      offers_accepted: offersAccepted,
      offer_acceptance_rate: offerAcceptanceRate,
      emails_sent: Number(emailCounts?.emails_sent || 0),
      emails_failed: Number(emailCounts?.emails_failed || 0),
    };
  },
};
