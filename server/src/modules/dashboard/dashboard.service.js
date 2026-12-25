import { dashboardRepository } from './dashboard.repository.js';

export const dashboardService = {
  async getCompanyDashboard(companyId) {
    return dashboardRepository.getCompanyStats(companyId);
  },
  async getPlatformDashboard() {
    return dashboardRepository.getPlatformStats();
  },
};
