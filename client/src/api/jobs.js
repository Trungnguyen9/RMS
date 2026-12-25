import http from './http.js';

export const jobsApi = {
  listPublic: (params) => http.get('/jobs', { params }).then((r) => r.data),
  getPublic: (id) => http.get(`/jobs/${id}`).then((r) => r.data),
  listByCompany: (companyId, params) => http.get(`/companies/${companyId}/jobs`, { params }).then((r) => r.data),
  getByCompany: (companyId, jobId) => http.get(`/companies/${companyId}/jobs/${jobId}`).then((r) => r.data),
  create: (companyId, body) => http.post(`/companies/${companyId}/jobs`, body).then((r) => r.data),
  update: (companyId, jobId, body) => http.patch(`/companies/${companyId}/jobs/${jobId}`, body).then((r) => r.data),
  remove: (companyId, jobId) => http.delete(`/companies/${companyId}/jobs/${jobId}`).then((r) => r.data),
};
