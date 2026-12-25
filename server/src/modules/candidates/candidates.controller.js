import { candidatesService } from './candidates.service.js';

export const candidatesController = {
  async getProfile(req, res) {
    res.json(await candidatesService.getProfile(req.user.id));
  },
  async upsertProfile(req, res) {
    res.json(await candidatesService.upsertProfile(req.user.id, req.body));
  },
  async getResume(req, res) {
    res.json(await candidatesService.getResume(req.user.id));
  },
  async uploadResume(req, res) {
    res.status(201).json(await candidatesService.uploadResume(req.user.id, req.file));
  },
  async downloadResume(req, res) {
    const file = await candidatesService.getResumeFileForDownload(req.user.id);
    res.setHeader('Content-Type', file.mimeType);
    res.download(file.fullPath, file.originalName);
  },
};
