import { interviewsService } from './interviews.service.js';

export const interviewsController = {
  async schedule(req, res) {
    res
      .status(201)
      .json(
        await interviewsService.schedule(
          req.params.companyId,
          req.params.applicationId,
          req.membership,
          req.user.id,
          req.body,
        ),
      );
  },
  async listByCompany(req, res) {
    res.json(await interviewsService.listByCompany(req.params.companyId, req.validatedQuery));
  },
  async getByCompany(req, res) {
    res.json(await interviewsService.getByCompany(req.params.companyId, req.params.interviewId));
  },
  async updateByCompany(req, res) {
    res.json(await interviewsService.updateByCompany(req.params.companyId, req.params.interviewId, req.body));
  },
  async listForInterviewer(req, res) {
    res.json(await interviewsService.listForInterviewer(req.user.id, req.validatedQuery));
  },
  async listForCandidate(req, res) {
    res.json(await interviewsService.listForCandidate(req.user.id, req.validatedQuery));
  },
  async submitFeedback(req, res) {
    res.status(201).json(await interviewsService.submitFeedback(req.user.id, req.params.interviewId, req.body));
  },
  async listFeedback(req, res) {
    res.json(await interviewsService.listFeedback(req.user, req.params.interviewId));
  },
};
