import { dashboardService } from './dashboard.service.js';

export const dashboardController = {
  async getCompanyDashboard(req, res) {
    res.json(await dashboardService.getCompanyDashboard(req.params.companyId));
  },
  async getPlatformDashboard(_req, res) {
    res.json(await dashboardService.getPlatformDashboard());
  },
};
