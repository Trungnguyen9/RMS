import http, { downloadAuthorizedFile } from './http.js';

export const applicationsApi = {
  apply: (jobId, body) => http.post(`/jobs/${jobId}/applications`, body).then((r) => r.data),
  listMine: (params) => http.get('/candidate/applications', { params }).then((r) => r.data),
  getMine: (id) => http.get(`/candidate/applications/${id}`).then((r) => r.data),
  withdraw: (id, body = {}) => http.post(`/candidate/applications/${id}/withdraw`, body).then((r) => r.data),
  listByCompany: (companyId, params) =>
    http.get(`/companies/${companyId}/applications`, { params }).then((r) => r.data),
  getByCompany: (companyId, applicationId) =>
    http.get(`/companies/${companyId}/applications/${applicationId}`).then((r) => r.data),
  updateStatus: (companyId, applicationId, body) =>
    http.patch(`/companies/${companyId}/applications/${applicationId}/status`, body).then((r) => r.data),
  downloadResumeSnapshot: (applicationId, fallbackName) =>
    downloadAuthorizedFile(`/applications/${applicationId}/resume`, fallbackName),
};
