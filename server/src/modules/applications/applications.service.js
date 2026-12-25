import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { withTransaction } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';
import { RESUME_STORAGE_ROOT, RESUME_SNAPSHOT_DIR } from '../../middlewares/uploadResume.js';
import { candidatesRepository } from '../candidates/candidates.repository.js';
import { jobsRepository } from '../jobs/jobs.repository.js';
import { usersRepository } from '../users/users.repository.js';
import { emailService } from '../email/email.service.js';
import { applicationsRepository } from './applications.repository.js';
import { RECRUITER_ALLOWED_TRANSITIONS, CANDIDATE_WITHDRAWABLE_STATUSES } from './applications.schema.js';

const toPublicApplication = ({ resume_file_path: _omit, ...app }) => app;

export const applicationsService = {
  /**
   * Transaction #1: Candidate nộp đơn ứng tuyển + chụp snapshot file CV độc lập + ghi status history ban đầu.
   */
  async apply(userId, jobId, { cover_letter }) {
    const job = await jobsRepository.findByIdRaw(jobId);
    if (!job) throw new AppError(404, 'JOB_NOT_FOUND', 'Không tìm thấy tin tuyển dụng');
    if (job.status !== 'open' || job.company_status !== 'active') {
      throw new AppError(409, 'JOB_NOT_OPEN', 'Tin tuyển dụng đã đóng hoặc không còn nhận hồ sơ');
    }

    const profile = await candidatesRepository.findProfileByUserId(userId);
    if (!profile) {
      throw new AppError(400, 'PROFILE_REQUIRED', 'Vui lòng hoàn thiện hồ sơ ứng viên trước khi ứng tuyển');
    }
    const resume = await candidatesRepository.findResumeByProfileId(profile.id);
    if (!resume) {
      throw new AppError(400, 'RESUME_REQUIRED', 'Vui lòng tải lên CV trước khi ứng tuyển');
    }

    const existing = await applicationsRepository.findByJobAndCandidate(jobId, profile.id);
    if (existing) {
      throw new AppError(409, 'DUPLICATE_APPLICATION', 'Bạn đã ứng tuyển vào vị trí này rồi');
    }

    // Chuẩn bị bản chụp CV độc lập trên đĩa
    const sourcePath = path.resolve(RESUME_STORAGE_ROOT, resume.file_path);
    if (!sourcePath.startsWith(RESUME_STORAGE_ROOT)) {
      throw new AppError(500, 'INVALID_STORAGE_PATH', 'Đường dẫn CV nguồn không hợp lệ');
    }
    try {
      await fs.access(sourcePath);
    } catch {
      throw new AppError(400, 'RESUME_FILE_MISSING', 'File CV hiện tại không tồn tại, vui lòng tải lên lại');
    }

    await fs.mkdir(RESUME_SNAPSHOT_DIR, { recursive: true });
    const ext = path.extname(resume.stored_name || resume.original_name || '.pdf') || '.pdf';
    const snapshotName = `${crypto.randomUUID()}${ext}`;
    const snapshotRelPath = `snapshots/${snapshotName}`;
    const snapshotFullPath = path.join(RESUME_SNAPSHOT_DIR, snapshotName);

    await fs.copyFile(sourcePath, snapshotFullPath);

    try {
      const appId = await withTransaction(async (tx) => {
        // Kiểm tra lại trong transaction để tránh race condition
        const jobInTx = await jobsRepository.findByIdRaw(jobId, tx);
        if (!jobInTx || jobInTx.status !== 'open' || jobInTx.company_status !== 'active') {
          throw new AppError(409, 'JOB_NOT_OPEN', 'Tin tuyển dụng đã đóng hoặc không còn nhận hồ sơ');
        }
        const dup = await applicationsRepository.findByJobAndCandidate(jobId, profile.id, tx);
        if (dup) {
          throw new AppError(409, 'DUPLICATE_APPLICATION', 'Bạn đã ứng tuyển vào vị trí này rồi');
        }

        const createdId = await applicationsRepository.create(
          {
            companyId: job.company_id,
            jobId,
            candidateProfileId: profile.id,
            resumeId: resume.id,
            resumeOriginalName: resume.original_name,
            resumeFilePath: snapshotRelPath,
            resumeMimeType: resume.mime_type,
            resumeFileSize: resume.file_size,
            coverLetter: cover_letter ?? null,
          },
          tx,
        );

        await applicationsRepository.addStatusHistory(
          {
            applicationId: createdId,
            fromStatus: null,
            toStatus: 'pending',
            changedByUserId: userId,
            note: 'Candidate submitted application',
          },
          tx,
        );
        return createdId;
      });

      const app = await applicationsRepository.findById(appId);
      const histories = await applicationsRepository.listStatusHistories(appId);

      // Gửi email sau khi transaction đã commit; lỗi email không ảnh hưởng nghiệp vụ
      await emailService.notifyApplicationReceived({
        companyId: app.company_id,
        applicationId: app.id,
        candidateEmail: app.candidate_email,
        candidateName: app.candidate_name,
        jobTitle: app.job_title,
        companyName: app.company_name,
      });

      return { ...toPublicApplication(app), status_histories: histories };
    } catch (err) {
      await fs.unlink(snapshotFullPath).catch(() => {});
      if (err?.code === 'ER_DUP_ENTRY') {
        throw new AppError(409, 'DUPLICATE_APPLICATION', 'Bạn đã ứng tuyển vào vị trí này rồi');
      }
      throw err;
    }
  },

  async listForCandidate(userId, queryParams) {
    const profile = await candidatesRepository.findProfileByUserId(userId);
    if (!profile) return { data: [], page: queryParams.page, limit: queryParams.limit, total: 0 };
    const { rows, total } = await applicationsRepository.listByCandidateProfile(profile.id, queryParams);
    return { data: rows.map(toPublicApplication), page: queryParams.page, limit: queryParams.limit, total };
  },

  async getForCandidate(userId, applicationId) {
    const app = await applicationsRepository.findById(applicationId);
    if (!app) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy hồ sơ ứng tuyển');
    if (app.candidate_user_id !== userId) {
      throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền xem hồ sơ ứng tuyển của người khác');
    }
    const histories = await applicationsRepository.listStatusHistories(applicationId);
    return { ...toPublicApplication(app), status_histories: histories };
  },

  async withdraw(userId, applicationId, { note }) {
    const app = await applicationsRepository.findById(applicationId);
    if (!app) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy hồ sơ ứng tuyển');
    if (app.candidate_user_id !== userId) {
      throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền rút hồ sơ của người khác');
    }
    if (!CANDIDATE_WITHDRAWABLE_STATUSES.has(app.status)) {
      throw new AppError(
        409,
        'CANNOT_WITHDRAW',
        `Không thể rút hồ sơ khi đang ở trạng thái "${app.status}" (chỉ được rút trước khi có offer)`,
      );
    }

    await withTransaction(async (tx) => {
      const locked = await applicationsRepository.findByIdForUpdate(applicationId, tx);
      if (!CANDIDATE_WITHDRAWABLE_STATUSES.has(locked.status)) {
        throw new AppError(409, 'CANNOT_WITHDRAW', 'Trạng thái hồ sơ không còn cho phép rút');
      }
      await applicationsRepository.updateStatus(applicationId, 'withdrawn', tx);
      await applicationsRepository.addStatusHistory(
        {
          applicationId,
          fromStatus: locked.status,
          toStatus: 'withdrawn',
          changedByUserId: userId,
          note: note || 'Candidate withdrew application',
        },
        tx,
      );
    });

    return this.getForCandidate(userId, applicationId);
  },

  async listForCompany(companyId, queryParams) {
    const { rows, total } = await applicationsRepository.listByCompany(companyId, queryParams);
    return { data: rows.map(toPublicApplication), page: queryParams.page, limit: queryParams.limit, total };
  },

  async getForCompany(companyId, applicationId) {
    const app = await applicationsRepository.findByCompanyAndId(companyId, applicationId);
    if (!app) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy hồ sơ ứng tuyển trong công ty này');
    const histories = await applicationsRepository.listStatusHistories(applicationId);
    return { ...toPublicApplication(app), status_histories: histories };
  },

  async updateStatusByCompany(companyId, applicationId, userId, { status: nextStatus, note }) {
    const app = await applicationsRepository.findByCompanyAndId(companyId, applicationId);
    if (!app) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy hồ sơ ứng tuyển trong công ty này');

    const allowed = RECRUITER_ALLOWED_TRANSITIONS[app.status] ?? [];
    if (!allowed.includes(nextStatus)) {
      throw new AppError(
        409,
        'INVALID_STATUS_TRANSITION',
        `Không thể chuyển trạng thái hồ sơ từ "${app.status}" sang "${nextStatus}"`,
      );
    }

    await withTransaction(async (tx) => {
      const locked = await applicationsRepository.findByIdForUpdate(applicationId, tx);
      const allowedLocked = RECRUITER_ALLOWED_TRANSITIONS[locked.status] ?? [];
      if (!allowedLocked.includes(nextStatus)) {
        throw new AppError(
          409,
          'INVALID_STATUS_TRANSITION',
          `Không thể chuyển trạng thái hồ sơ từ "${locked.status}" sang "${nextStatus}"`,
        );
      }
      await applicationsRepository.updateStatus(applicationId, nextStatus, tx);
      await applicationsRepository.addStatusHistory(
        {
          applicationId,
          fromStatus: locked.status,
          toStatus: nextStatus,
          changedByUserId: userId,
          note: note || null,
        },
        tx,
      );
    });

    return this.getForCompany(companyId, applicationId);
  },

  /**
   * Chỉ cho phép tải CV snapshot của application nếu user là:
   * - Candidate sở hữu application, HOẶC
   * - Company Admin / Recruiter đang active của công ty sở hữu application, HOẶC
   * - Interviewer đang active được phân công vào ít nhất một interview của application.
   */
  async getResumeSnapshotForDownload(user, applicationId) {
    const app = await applicationsRepository.findById(applicationId);
    if (!app) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy hồ sơ ứng tuyển');

    let authorized = app.candidate_user_id === user.id;
    if (!authorized) {
      const membership = await usersRepository.findMembershipWithRoles(user.id, app.company_id);
      if (
        membership &&
        membership.status === 'active' &&
        (membership.roles.includes('company_admin') || membership.roles.includes('recruiter'))
      ) {
        authorized = true;
      }
    }
    if (!authorized) {
      authorized = await applicationsRepository.isUserAssignedInterviewerForApplication(user.id, applicationId);
    }
    if (!authorized) {
      throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền tải CV của hồ sơ ứng tuyển này');
    }

    const fullPath = path.resolve(RESUME_STORAGE_ROOT, app.resume_file_path);
    if (!fullPath.startsWith(RESUME_STORAGE_ROOT)) {
      throw new AppError(500, 'INVALID_STORAGE_PATH', 'Đường dẫn file CV không hợp lệ');
    }
    try {
      await fs.access(fullPath);
    } catch {
      throw new AppError(404, 'RESUME_FILE_MISSING', 'Không tìm thấy file CV snapshot trên hệ thống');
    }
    return {
      fullPath,
      originalName: app.resume_original_name,
      mimeType: app.resume_mime_type,
    };
  },
};

