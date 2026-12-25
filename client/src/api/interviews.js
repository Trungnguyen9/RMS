import http from './http.js';

export const interviewsApi = {
  schedule: (companyId, applicationId, body) =>
    http.post(`/companies/${companyId}/applications/${applicationId}/interviews`, body).then((r) => r.data),
  listByCompany: (companyId, params) =>
    http.get(`/companies/${companyId}/interviews`, { params }).then((r) => r.data),
  getByCompany: (companyId, interviewId) =>
    http.get(`/companies/${companyId}/interviews/${interviewId}`).then((r) => r.data),
  updateByCompany: (companyId, interviewId, body) =>
    http.patch(`/companies/${companyId}/interviews/${interviewId}`, body).then((r) => r.data),
  listAssigned: (params) => http.get('/interviewer/interviews', { params }).then((r) => r.data),
  listForCandidate: (params) => http.get('/candidate/interviews', { params }).then((r) => r.data),
  submitFeedback: (interviewId, body) =>
    http.post(`/interviews/${interviewId}/feedback`, body).then((r) => r.data),
  listFeedback: (interviewId) => http.get(`/interviews/${interviewId}/feedback`).then((r) => r.data),
};
