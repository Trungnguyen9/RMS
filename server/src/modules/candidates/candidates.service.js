import fs from 'node:fs/promises';
import path from 'node:path';
import { withTransaction } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';
import { RESUME_STORAGE_ROOT } from '../../middlewares/uploadResume.js';
import { candidatesRepository } from './candidates.repository.js';

const toPublicResume = (r) =>
  r
    ? {
        id: r.id,
        original_name: r.original_name,
        mime_type: r.mime_type,
        file_size: r.file_size,
        created_at: r.created_at,
        updated_at: r.updated_at,
      }
    : null;

export const candidatesService = {
  async getProfile(userId) {
    const profile = await candidatesRepository.findProfileByUserId(userId);
    if (!profile) return { profile: null, resume: null };
    const resume = await candidatesRepository.findResumeByProfileId(profile.id);
    return { profile, resume: toPublicResume(resume) };
  },

  async upsertProfile(userId, input) {
    const existing = await candidatesRepository.findProfileByUserId(userId);
    if (existing) {
      await candidatesRepository.updateProfile(userId, input);
    } else {
      await candidatesRepository.createProfile(userId, input);
    }
    return this.getProfile(userId);
  },

  async getResume(userId) {
    const profile = await candidatesRepository.findProfileByUserId(userId);
    if (!profile) return { resume: null };
    const resume = await candidatesRepository.findResumeByProfileId(profile.id);
    return { resume: toPublicResume(resume) };
  },

  async uploadResume(userId, file) {
    if (!file) throw new AppError(400, 'FILE_REQUIRED', 'Vui lòng chọn file CV để tải lên');

    const relPath = `current/${file.filename}`;
    let previousFilePath = null;
    try {
      const result = await withTransaction(async (tx) => {
        let profile = await candidatesRepository.findProfileByUserId(userId, tx);
        let profileId = profile?.id;
        if (!profileId) {
          profileId = await candidatesRepository.createProfile(userId, {}, tx);
        }
        const upserted = await candidatesRepository.upsertResume(
          profileId,
          {
            originalName: file.originalname,
            storedName: file.filename,
            filePath: relPath,
            mimeType: file.mimetype,
            fileSize: file.size,
          },
          tx,
        );
        previousFilePath = upserted.previousFilePath;
        return candidatesRepository.findResumeByProfileId(profileId, tx);
      });

      // Xóa file CV hiện tại cũ (nằm trong current/); không bao giờ đụng vào snapshots/ của applications cũ.
      if (previousFilePath && previousFilePath !== relPath && previousFilePath.startsWith('current/')) {
        const oldFullPath = path.resolve(RESUME_STORAGE_ROOT, previousFilePath);
        if (oldFullPath.startsWith(RESUME_STORAGE_ROOT)) {
          await fs.unlink(oldFullPath).catch(() => {});
        }
      }

      return { resume: toPublicResume(result) };
    } catch (err) {
      // Dọn file mới upload nếu transaction DB thất bại
      await fs.unlink(file.path).catch(() => {});
      throw err;
    }
  },

  async getResumeFileForDownload(userId) {
    const profile = await candidatesRepository.findProfileByUserId(userId);
    if (!profile) throw new AppError(404, 'RESUME_NOT_FOUND', 'Bạn chưa tải lên CV');
    const resume = await candidatesRepository.findResumeByProfileId(profile.id);
    if (!resume) throw new AppError(404, 'RESUME_NOT_FOUND', 'Bạn chưa tải lên CV');

    const fullPath = path.resolve(RESUME_STORAGE_ROOT, resume.file_path);
    if (!fullPath.startsWith(RESUME_STORAGE_ROOT)) {
      throw new AppError(500, 'INVALID_STORAGE_PATH', 'Đường dẫn file CV không hợp lệ');
    }
    try {
      await fs.access(fullPath);
    } catch {
      throw new AppError(404, 'RESUME_FILE_MISSING', 'Không tìm thấy file CV trên hệ thống');
    }
    return {
      fullPath,
      originalName: resume.original_name,
      mimeType: resume.mime_type,
    };
  },
};
