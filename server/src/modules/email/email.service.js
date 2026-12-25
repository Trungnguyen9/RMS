import nodemailer from 'nodemailer';
import { env } from '../../config/env.js';
import { emailRepository } from './email.repository.js';

let cachedTransporter = null;

function getTransporter() {
  if (cachedTransporter) return cachedTransporter;
  if (env.smtp.host) {
    cachedTransporter = nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.secure,
      auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined,
    });
  } else {
    // Chế độ an toàn khi chưa cấu hình SMTP thật: tạo gói email chuẩn qua jsonTransport để demo & test offline
    cachedTransporter = nodemailer.createTransport({ jsonTransport: true });
  }
  return cachedTransporter;
}

/**
 * Gửi email thông báo và ghi email_logs.
 * Tuyệt đối KHÔNG ném lỗi ra ngoài để lỗi email không bao giờ làm hỏng/rollback nghiệp vụ đã commit.
 */
async function sendAndLog({
  companyId = null,
  eventType,
  recipientEmail,
  subject,
  text,
  relatedEntityType = null,
  relatedEntityId = null,
}) {
  if (!recipientEmail) return null;
  try {
    const info = await getTransporter().sendMail({
      from: env.smtp.from,
      to: recipientEmail,
      subject,
      text,
    });
    await emailRepository.createLog({
      companyId,
      eventType,
      recipientEmail,
      subject,
      relatedEntityType,
      relatedEntityId,
      status: 'sent',
      providerMessageId: info?.messageId || null,
      sentAt: new Date(),
    });
    return { status: 'sent', messageId: info?.messageId || null };
  } catch (err) {
    const errMsg = String(err?.message || err).slice(0, 1000);
    console.error(`[email] failed (${eventType} -> ${recipientEmail}):`, errMsg);
    try {
      await emailRepository.createLog({
        companyId,
        eventType,
        recipientEmail,
        subject,
        relatedEntityType,
        relatedEntityId,
        status: 'failed',
        errorMessage: errMsg,
      });
    } catch (logErr) {
      console.error('[email] failed to write email_logs:', logErr?.message || logErr);
    }
    return { status: 'failed', error: errMsg };
  }
}

export const emailService = {
  /** Cho phép test inject transporter giả lập lỗi SMTP */
  _setTransporterForTest(customTransporter) {
    cachedTransporter = customTransporter;
  },

  sendAndLog,

  async notifyApplicationReceived({ companyId, applicationId, candidateEmail, candidateName, jobTitle, companyName }) {
    return sendAndLog({
      companyId,
      eventType: 'APPLICATION_RECEIVED',
      recipientEmail: candidateEmail,
      subject: `[${companyName}] Đã tiếp nhận hồ sơ ứng tuyển - ${jobTitle}`,
      text: `Xin chào ${candidateName},\n\n${companyName} đã nhận được hồ sơ ứng tuyển của bạn cho vị trí "${jobTitle}". Chúng tôi sẽ xem xét và phản hồi sớm nhất.\n\nTrân trọng,\nRMS Platform`,
      relatedEntityType: 'application',
      relatedEntityId: applicationId,
    });
  },

  async notifyInterviewScheduled({
    companyId,
    interviewId,
    candidateEmail,
    candidateName,
    jobTitle,
    companyName,
    interviewTitle,
    scheduledAt,
    mode,
    locationOrLink,
  }) {
    return sendAndLog({
      companyId,
      eventType: 'INTERVIEW_SCHEDULED',
      recipientEmail: candidateEmail,
      subject: `[${companyName}] Thư mời phỏng vấn - ${jobTitle}`,
      text: `Xin chào ${candidateName},\n\nBạn có lịch phỏng vấn "${interviewTitle}" cho vị trí "${jobTitle}" tại ${companyName}.\n- Thời gian: ${new Date(scheduledAt).toISOString()}\n- Hình thức: ${mode}\n- Địa điểm / Link: ${locationOrLink || 'Sẽ thông báo sau'}\n\nTrân trọng,\nRMS Platform`,
      relatedEntityType: 'interview',
      relatedEntityId: interviewId,
    });
  },

  async notifyOfferSent({
    companyId,
    offerId,
    candidateEmail,
    candidateName,
    jobTitle,
    companyName,
    offerNumber,
    salaryAmount,
    currency,
    expiresAt,
  }) {
    return sendAndLog({
      companyId,
      eventType: 'OFFER_SENT',
      recipientEmail: candidateEmail,
      subject: `[${companyName}] Thư mời nhận việc (Offer #${offerNumber}) - ${jobTitle}`,
      text: `Xin chào ${candidateName},\n\nChúc mừng bạn đã nhận được đề nghị nhận việc (Offer #${offerNumber}) cho vị trí "${jobTitle}" tại ${companyName}.\n- Mức lương đề nghị: ${salaryAmount} ${currency}\n- Hạn phản hồi: ${new Date(expiresAt).toISOString()}\n\nVui lòng đăng nhập hệ thống RMS để xem chi tiết và phản hồi.\n\nTrân trọng,\nRMS Platform`,
      relatedEntityType: 'offer',
      relatedEntityId: offerId,
    });
  },

  async notifyOfferResponded({
    companyId,
    offerId,
    recipientEmail,
    candidateName,
    jobTitle,
    companyName,
    offerNumber,
    decision,
  }) {
    const label = decision === 'accepted' ? 'CHẤP NHẬN' : 'TỪ CHỐI';
    return sendAndLog({
      companyId,
      eventType: 'OFFER_RESPONDED',
      recipientEmail,
      subject: `[${companyName}] Ứng viên ${candidateName} đã ${label} Offer #${offerNumber}`,
      text: `Ứng viên ${candidateName} đã ${label} Offer #${offerNumber} cho vị trí "${jobTitle}" tại ${companyName}.\n\nVui lòng kiểm tra hệ thống RMS để xem chi tiết.`,
      relatedEntityType: 'offer',
      relatedEntityId: offerId,
    });
  },

  async listByCompany(companyId, queryParams) {
    const { rows, total } = await emailRepository.list({ companyId, ...queryParams });
    return { data: rows, page: queryParams.page, limit: queryParams.limit, total };
  },

  async listAll(queryParams) {
    const { rows, total } = await emailRepository.list({
      companyId: null,
      filterCompanyId: queryParams.company_id ?? null,
      ...queryParams,
    });
    return { data: rows, page: queryParams.page, limit: queryParams.limit, total };
  },
};
