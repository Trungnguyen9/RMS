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
import itemsRoutes from './modules/items/items.routes.js';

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
  app.use('/api/job-categories', jobCategoriesRouter);
  app.use('/api/skills', skillsRouter);
  app.use('/api/candidate', candidatesRoutes);
  app.use('/api/jobs', publicJobsRouter);
  app.use('/api/items', itemsRoutes);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
