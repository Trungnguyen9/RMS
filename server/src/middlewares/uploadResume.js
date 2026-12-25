import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

const here = path.dirname(fileURLToPath(import.meta.url));
export const RESUME_STORAGE_ROOT = path.resolve(here, '../../storage/resumes');
export const RESUME_CURRENT_DIR = path.join(RESUME_STORAGE_ROOT, 'current');
export const RESUME_SNAPSHOT_DIR = path.join(RESUME_STORAGE_ROOT, 'snapshots');

const ALLOWED_MIMES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);
const ALLOWED_EXTS = new Set(['.pdf', '.doc', '.docx']);

const storage = multer.diskStorage({
  destination(_req, _file, cb) {
    fs.mkdirSync(RESUME_CURRENT_DIR, { recursive: true });
    cb(null, RESUME_CURRENT_DIR);
  },
  filename(_req, file, cb) {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt = ALLOWED_EXTS.has(ext) ? ext : '.pdf';
    cb(null, `${crypto.randomUUID()}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: env.upload.maxResumeSizeBytes },
  fileFilter(_req, file, cb) {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_MIMES.has(file.mimetype) || !ALLOWED_EXTS.has(ext)) {
      return cb(new AppError(400, 'INVALID_FILE_TYPE', 'Chỉ chấp nhận file CV định dạng PDF, DOC hoặc DOCX'));
    }
    cb(null, true);
  },
});

export function uploadResumeMiddleware(req, res, next) {
  upload.single('resume')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof AppError) return next(err);
    if (err.code === 'LIMIT_FILE_SIZE') {
      return next(
        new AppError(
          400,
          'FILE_TOO_LARGE',
          `Dung lượng file CV tối đa ${Math.round(env.upload.maxResumeSizeBytes / (1024 * 1024))}MB`,
        ),
      );
    }
    return next(new AppError(400, 'UPLOAD_ERROR', err.message || 'Tải file CV thất bại'));
  });
}
