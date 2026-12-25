import { catalogService } from './catalog.service.js';

export const catalogController = {
  async listCategories(req, res) {
    res.json(await catalogService.listCategories(req.validatedQuery));
  },
  async getCategory(req, res) {
    res.json(await catalogService.getCategory(req.params.id));
  },
  async createCategory(req, res) {
    res.status(201).json(await catalogService.createCategory(req.body));
  },
  async updateCategory(req, res) {
    res.json(await catalogService.updateCategory(req.params.id, req.body));
  },
  async deleteCategory(req, res) {
    await catalogService.deleteCategory(req.params.id);
    res.status(204).end();
  },
  async listSkills(req, res) {
    res.json(await catalogService.listSkills(req.validatedQuery));
  },
  async createSkill(req, res) {
    res.status(201).json(await catalogService.createSkill(req.body));
  },
};
