import http, { downloadAuthorizedFile } from './http.js';

export const candidatesApi = {
  getProfile: () => http.get('/candidate/profile').then((r) => r.data),
  upsertProfile: (body) => http.put('/candidate/profile', body).then((r) => r.data),
  getResume: () => http.get('/candidate/resume').then((r) => r.data),
  uploadResume: (file) => {
    const form = new FormData();
    form.append('resume', file);
    return http
      .post('/candidate/resume', form, { headers: { 'Content-Type': 'multipart/form-data' } })
      .then((r) => r.data);
  },
  downloadResume: (fallbackName) => downloadAuthorizedFile('/candidate/resume/download', fallbackName),
};
