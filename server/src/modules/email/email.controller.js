import { emailService } from './email.service.js';

export const emailController = {
  async listByCompany(req, res) {
    res.json(await emailService.listByCompany(req.params.companyId, req.validatedQuery));
  },
  async listAll(req, res) {
    res.json(await emailService.listAll(req.validatedQuery));
  },
};
