import http from './http.js';

export const offersApi = {
  create: (companyId, applicationId, body) =>
    http.post(`/companies/${companyId}/applications/${applicationId}/offers`, body).then((r) => r.data),
  listByCompany: (companyId, params) => http.get(`/companies/${companyId}/offers`, { params }).then((r) => r.data),
  send: (companyId, offerId) => http.post(`/companies/${companyId}/offers/${offerId}/send`).then((r) => r.data),
  withdraw: (companyId, offerId) => http.post(`/companies/${companyId}/offers/${offerId}/withdraw`).then((r) => r.data),
  listMine: (params) => http.get('/candidate/offers', { params }).then((r) => r.data),
  respond: (offerId, body) => http.post(`/candidate/offers/${offerId}/respond`, body).then((r) => r.data),
};
