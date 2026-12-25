import http from './http.js';

export const dashboardApi = {
  getCompanyStats: (companyId) => http.get(`/companies/${companyId}/dashboard`).then((r) => r.data),
  getPlatformStats: () => http.get('/admin/dashboard').then((r) => r.data),
  listCompanyEmailLogs: (companyId, params) =>
    http.get(`/companies/${companyId}/email-logs`, { params }).then((r) => r.data),
  listAdminEmailLogs: (params) => http.get('/admin/email-logs', { params }).then((r) => r.data),
};
