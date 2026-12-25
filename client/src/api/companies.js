import http from './http.js';

export const companiesApi = {
  list: (params) => http.get('/companies', { params }).then((r) => r.data),
  get: (companyId) => http.get(`/companies/${companyId}`).then((r) => r.data),
  create: (body) => http.post('/companies', body).then((r) => r.data),
  update: (companyId, body) => http.patch(`/companies/${companyId}`, body).then((r) => r.data),
  deactivate: (companyId) => http.delete(`/companies/${companyId}`).then((r) => r.data),
  listMemberships: (companyId, params) =>
    http.get(`/companies/${companyId}/memberships`, { params }).then((r) => r.data),
  addMembership: (companyId, body) =>
    http.post(`/companies/${companyId}/memberships`, body).then((r) => r.data),
  updateMembership: (companyId, membershipId, body) =>
    http.patch(`/companies/${companyId}/memberships/${membershipId}`, body).then((r) => r.data),
};
