import { applicationsService } from './applications.service.js';

export const applicationsController = {
  async apply(req, res) {
    res.status(201).json(await applicationsService.apply(req.user.id, req.params.jobId, req.body));
  },
  async listForCandidate(req, res) {
    res.json(await applicationsService.listForCandidate(req.user.id, req.validatedQuery));
  },
  async getForCandidate(req, res) {
    res.json(await applicationsService.getForCandidate(req.user.id, req.params.id));
  },
  async withdraw(req, res) {
    res.json(await applicationsService.withdraw(req.user.id, req.params.id, req.body));
  },
  async listForCompany(req, res) {
    res.json(await applicationsService.listForCompany(req.params.companyId, req.validatedQuery));
  },
  async getForCompany(req, res) {
    res.json(await applicationsService.getForCompany(req.params.companyId, req.params.applicationId));
  },
  async updateStatusByCompany(req, res) {
    res.json(
      await applicationsService.updateStatusByCompany(
        req.params.companyId,
        req.params.applicationId,
        req.user.id,
        req.body,
      ),
    );
  },
  async downloadResumeSnapshot(req, res) {
    const file = await applicationsService.getResumeSnapshotForDownload(req.user, req.params.id);
    res.setHeader('Content-Type', file.mimeType);
    res.download(file.fullPath, file.originalName);
  },
};
