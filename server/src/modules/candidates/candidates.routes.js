import { Router } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { validate } from '../../middlewares/validate.js';
import { requireAuth } from '../../middlewares/auth.js';
import { requireRole } from '../../middlewares/requireRole.js';
import { uploadResumeMiddleware } from '../../middlewares/uploadResume.js';
import { candidatesController } from './candidates.controller.js';
import { upsertCandidateProfileSchema } from './candidates.schema.js';

const router = Router();
router.use(requireAuth, requireRole('candidate'));

router.get('/profile', asyncHandler(candidatesController.getProfile));
router.put('/profile', validate({ body: upsertCandidateProfileSchema }), asyncHandler(candidatesController.upsertProfile));
router.get('/resume', asyncHandler(candidatesController.getResume));
router.post('/resume', uploadResumeMiddleware, asyncHandler(candidatesController.uploadResume));
router.get('/resume/download', asyncHandler(candidatesController.downloadResume));

export default router;
