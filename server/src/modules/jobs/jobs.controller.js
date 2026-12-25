import { jobsService } from './jobs.service.js';

export const jobsController = {
  async listPublic(req, res) {
    res.json(await jobsService.listPublic(req.validatedQuery));
  },
  async getPublic(req, res) {
    res.json(await jobsService.getPublic(req.params.id));
  },
  async listByCompany(req, res) {
    res.json(await jobsService.listByCompany(req.params.companyId, req.validatedQuery));
  },
  async getByCompany(req, res) {
    res.json(await jobsService.getByCompany(req.params.companyId, req.params.jobId));
  },
  async create(req, res) {
    res.status(201).json(await jobsService.create(req.params.companyId, req.membership, req.body));
  },
  async update(req, res) {
    res.json(await jobsService.update(req.params.companyId, req.params.jobId, req.body));
  },
  async remove(req, res) {
    const result = await jobsService.remove(req.params.companyId, req.params.jobId);
    if (result.action === 'deleted') return res.status(204).end();
    res.json(result);
  },
};
