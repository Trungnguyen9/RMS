import { companiesService } from './companies.service.js';

export const companiesController = {
  async list(req, res) {
    res.json(await companiesService.list(req.validatedQuery));
  },
  async get(req, res) {
    res.json(await companiesService.getById(req.params.companyId, req.user));
  },
  async create(req, res) {
    res.status(201).json(await companiesService.create(req.body));
  },
  async update(req, res) {
    res.json(await companiesService.update(req.params.companyId, req.body, req.user));
  },
  async deactivate(req, res) {
    res.json(await companiesService.deactivate(req.params.companyId));
  },
  async listMemberships(req, res) {
    res.json(await companiesService.listMemberships(req.params.companyId, req.validatedQuery));
  },
  async addMembership(req, res) {
    res.status(201).json(await companiesService.addMembership(req.params.companyId, req.body));
  },
  async updateMembership(req, res) {
    res.json(
      await companiesService.updateMembership(req.params.companyId, req.params.membershipId, req.body),
    );
  },
};
