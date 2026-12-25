import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import morgan from 'morgan';
import { env } from './config/env.js';
import { pingDb } from './config/db.js';
import { notFound } from './middlewares/notFound.js';
import { errorHandler } from './middlewares/errorHandler.js';
import authRoutes from './modules/auth/auth.routes.js';
import companiesRoutes from './modules/companies/companies.routes.js';
import { jobCategoriesRouter, skillsRouter } from './modules/catalog/catalog.routes.js';
import candidatesRoutes from './modules/candidates/candidates.routes.js';
import { publicJobsRouter, companyJobsRouter } from './modules/jobs/jobs.routes.js';
import {
  jobApplyRouter,
  candidateApplicationsRouter,
  companyApplicationsRouter,
  applicationResumeRouter,
} from './modules/applications/applications.routes.js';
import {
  companyAppInterviewsRouter,
  companyInterviewsRouter,
  interviewerInterviewsRouter,
  candidateInterviewsRouter,
  interviewFeedbackRouter,
} from './modules/interviews/interviews.routes.js';
import {
  companyAppOffersRouter,
  companyOffersRouter,
  candidateOffersRouter,
} from './modules/offers/offers.routes.js';
import { companyDashboardRouter, adminDashboardRouter } from './modules/dashboard/dashboard.routes.js';
import { companyEmailLogsRouter, adminEmailLogsRouter } from './modules/email/email.routes.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(cors({ origin: env.clientOrigin }));
  app.use(morgan(env.nodeEnv === 'production' ? 'combined' : 'dev'));
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', async (_req, res) => {
    if (await pingDb()) return res.json({ status: 'ok', db: true });
    res.status(503).json({ error: { code: 'DB_UNAVAILABLE', message: 'Không kết nối được database' } });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/companies', companiesRoutes);
  app.use('/api/companies/:companyId/jobs', companyJobsRouter);
  app.use('/api/companies/:companyId/applications/:applicationId/interviews', companyAppInterviewsRouter);
  app.use('/api/companies/:companyId/applications/:applicationId/offers', companyAppOffersRouter);
  app.use('/api/companies/:companyId/applications', companyApplicationsRouter);
  app.use('/api/companies/:companyId/interviews', companyInterviewsRouter);
  app.use('/api/companies/:companyId/offers', companyOffersRouter);
  app.use('/api/companies/:companyId/dashboard', companyDashboardRouter);
  app.use('/api/companies/:companyId/email-logs', companyEmailLogsRouter);
  app.use('/api/admin/dashboard', adminDashboardRouter);
  app.use('/api/admin/email-logs', adminEmailLogsRouter);
  app.use('/api/job-categories', jobCategoriesRouter);
  app.use('/api/skills', skillsRouter);
  app.use('/api/candidate/applications', candidateApplicationsRouter);
  app.use('/api/candidate/interviews', candidateInterviewsRouter);
  app.use('/api/candidate/offers', candidateOffersRouter);
  app.use('/api/candidate', candidatesRoutes);
  app.use('/api/interviewer/interviews', interviewerInterviewsRouter);
  app.use('/api/interviews', interviewFeedbackRouter);
  app.use('/api/applications', applicationResumeRouter);
  app.use('/api/jobs/:jobId/applications', jobApplyRouter);
  app.use('/api/jobs', publicJobsRouter);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
