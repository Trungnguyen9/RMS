import { withTransaction } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';
import { applicationsRepository } from '../applications/applications.repository.js';
import { usersRepository } from '../users/users.repository.js';
import { emailService } from '../email/email.service.js';
import { interviewsRepository } from './interviews.repository.js';

const SCHEDULABLE_APP_STATUSES = new Set(['reviewing', 'shortlisted', 'interviewing']);

export const interviewsService = {
  /**
   * Transaction #2: Tạo lịch interview + gán participants + tự động chuyển application sang 'interviewing' & ghi history.
   */
  async schedule(companyId, applicationId, membership, userId, input) {
    const app = await applicationsRepository.findByCompanyAndId(companyId, applicationId);
    if (!app) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy hồ sơ ứng tuyển trong công ty này');
    if (!SCHEDULABLE_APP_STATUSES.has(app.status)) {
      throw new AppError(
        409,
        'INVALID_APPLICATION_STATE',
        `Chỉ có thể lên lịch phỏng vấn cho hồ sơ ở trạng thái reviewing, shortlisted hoặc interviewing (hiện tại: ${app.status})`,
      );
    }

    const uniqueMemberIds = [...new Set(input.participants.map((p) => p.company_membership_id))];
    const validMembers = await interviewsRepository.findActiveCompanyMembershipsByIds(companyId, uniqueMemberIds);
    if (validMembers.length !== uniqueMemberIds.length) {
      throw new AppError(
        400,
        'INVALID_PARTICIPANT',
        'Một hoặc nhiều người phỏng vấn không thuộc công ty này hoặc đã ngừng hoạt động',
      );
    }

    const interviewId = await withTransaction(async (tx) => {
      const lockedApp = await applicationsRepository.findByIdForUpdate(applicationId, tx);
      if (!lockedApp || lockedApp.company_id !== companyId || !SCHEDULABLE_APP_STATUSES.has(lockedApp.status)) {
        throw new AppError(409, 'INVALID_APPLICATION_STATE', 'Trạng thái hồ sơ không hợp lệ để lên lịch phỏng vấn');
      }

      const roundNumber = input.round_number ?? (await interviewsRepository.getNextRoundNumber(applicationId, tx));
      const createdId = await interviewsRepository.create(
        {
          companyId,
          applicationId,
          scheduledByMembershipId: membership.id,
          roundNumber,
          title: input.title,
          scheduledAt: input.scheduled_at,
          durationMinutes: input.duration_minutes,
          mode: input.mode,
          locationOrLink: input.location_or_link,
          notes: input.notes,
        },
        tx,
      );

      const seen = new Set();
      for (const p of input.participants) {
        if (seen.has(p.company_membership_id)) continue;
        seen.add(p.company_membership_id);
        await interviewsRepository.addParticipant(
          {
            companyId,
            interviewId: createdId,
            companyMembershipId: p.company_membership_id,
            participantRole: p.participant_role,
          },
          tx,
        );
      }

      if (lockedApp.status !== 'interviewing') {
        await applicationsRepository.updateStatus(applicationId, 'interviewing', tx);
        await applicationsRepository.addStatusHistory(
          {
            applicationId,
            fromStatus: lockedApp.status,
            toStatus: 'interviewing',
            changedByUserId: userId,
            note: `Scheduled interview: ${input.title}`,
          },
          tx,
        );
      }

      return createdId;
    });

    const detail = await this.getByCompany(companyId, interviewId);

    // Gửi email sau khi transaction đã commit
    await emailService.notifyInterviewScheduled({
      companyId: detail.company_id,
      interviewId: detail.id,
      candidateEmail: detail.candidate_email,
      candidateName: detail.candidate_name,
      jobTitle: detail.job_title,
      companyName: detail.company_name,
      interviewTitle: detail.title,
      scheduledAt: detail.scheduled_at,
      mode: detail.mode,
      locationOrLink: detail.location_or_link,
    });

    return detail;
  },

  async listByCompany(companyId, queryParams) {
    const { rows, total } = await interviewsRepository.listByCompany(companyId, queryParams);
    return { data: rows, page: queryParams.page, limit: queryParams.limit, total };
  },

  async getByCompany(companyId, interviewId) {
    const interview = await interviewsRepository.findByCompanyAndId(companyId, interviewId);
    if (!interview) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy lịch phỏng vấn');
    const [participants, feedback] = await Promise.all([
      interviewsRepository.listParticipants(interviewId),
      interviewsRepository.listFeedbackByInterview(interviewId),
    ]);
    return { ...interview, participants, feedback };
  },

  async updateByCompany(companyId, interviewId, input) {
    const existing = await interviewsRepository.findByCompanyAndId(companyId, interviewId);
    if (!existing) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy lịch phỏng vấn');
    if (existing.status !== 'scheduled' && input.status && input.status !== existing.status) {
      throw new AppError(409, 'INVALID_STATUS_TRANSITION', `Không thể đổi trạng thái buổi phỏng vấn đã "${existing.status}"`);
    }
    await interviewsRepository.update(companyId, interviewId, input);
    return this.getByCompany(companyId, interviewId);
  },

  async listForInterviewer(userId, queryParams) {
    const { rows, total } = await interviewsRepository.listForInterviewer(userId, queryParams);
    return { data: rows, page: queryParams.page, limit: queryParams.limit, total };
  },

  async listForCandidate(userId, queryParams) {
    const { rows, total } = await interviewsRepository.listForCandidate(userId, queryParams);
    return { data: rows, page: queryParams.page, limit: queryParams.limit, total };
  },

  async submitFeedback(userId, interviewId, input) {
    const interview = await interviewsRepository.findById(interviewId);
    if (!interview) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy lịch phỏng vấn');
    if (interview.status === 'cancelled') {
      throw new AppError(409, 'INTERVIEW_CANCELLED', 'Không thể gửi đánh giá cho buổi phỏng vấn đã hủy');
    }

    const participant = await interviewsRepository.findActiveParticipantForUser(interviewId, userId);
    if (!participant) {
      throw new AppError(403, 'NOT_ASSIGNED_INTERVIEWER', 'Chỉ người phỏng vấn được phân công mới được gửi đánh giá');
    }

    const existing = await interviewsRepository.findFeedbackByParticipantId(participant.id);
    if (existing) {
      throw new AppError(409, 'FEEDBACK_ALREADY_SUBMITTED', 'Bạn đã gửi đánh giá cho buổi phỏng vấn này rồi');
    }

    try {
      await interviewsRepository.createFeedback(participant.id, input);
    } catch (err) {
      if (err?.code === 'ER_DUP_ENTRY') {
        throw new AppError(409, 'FEEDBACK_ALREADY_SUBMITTED', 'Bạn đã gửi đánh giá cho buổi phỏng vấn này rồi');
      }
      throw err;
    }

    const list = await interviewsRepository.listFeedbackByInterview(interviewId);
    return list.find((f) => f.interview_participant_id === participant.id);
  },

  async listFeedback(user, interviewId) {
    const interview = await interviewsRepository.findById(interviewId);
    if (!interview) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy lịch phỏng vấn');

    let allowed = false;
    const participant = await interviewsRepository.findActiveParticipantForUser(interviewId, user.id);
    if (participant) allowed = true;
    if (!allowed) {
      const membership = await usersRepository.findMembershipWithRoles(user.id, interview.company_id);
      if (
        membership &&
        membership.status === 'active' &&
        (membership.roles.includes('company_admin') || membership.roles.includes('recruiter'))
      ) {
        allowed = true;
      }
    }
    if (!allowed) {
      throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền xem đánh giá của buổi phỏng vấn này');
    }

    return { data: await interviewsRepository.listFeedbackByInterview(interviewId) };
  },
};

