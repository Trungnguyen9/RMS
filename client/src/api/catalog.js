import http from './http.js';

export const catalogApi = {
  listCategories: (params) => http.get('/job-categories', { params }).then((r) => r.data),
  createCategory: (body) => http.post('/job-categories', body).then((r) => r.data),
  updateCategory: (id, body) => http.patch(`/job-categories/${id}`, body).then((r) => r.data),
  deleteCategory: (id) => http.delete(`/job-categories/${id}`),
  listSkills: (params) => http.get('/skills', { params }).then((r) => r.data),
  createSkill: (body) => http.post('/skills', body).then((r) => r.data),
};
