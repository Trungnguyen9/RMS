import axios from 'axios';

export const TOKEN_KEY = 'token';

const http = axios.create({ baseURL: '/api' });

http.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

http.interceptors.response.use(
  (res) => res,
  (err) => {
    const publicPaths = ['/login', '/register', '/jobs', '/'];
    const onPublicPage = publicPaths.includes(window.location.pathname);
    if (err.response?.status === 401 && !onPublicPage && localStorage.getItem(TOKEN_KEY)) {
      localStorage.removeItem(TOKEN_KEY);
      window.location.assign('/login');
    }
    return Promise.reject(err);
  },
);

/** Tải file nhị phân (CV) qua endpoint có xác thực và kích hoạt download trình duyệt. */
export async function downloadAuthorizedFile(url, fallbackName = 'resume.pdf') {
  const res = await http.get(url, { responseType: 'blob' });
  const disposition = res.headers['content-disposition'] || '';
  const match = /filename\*?=(?:UTF-8''|")?([^";\n]+)/i.exec(disposition);
  const filename = match ? decodeURIComponent(match[1].replace(/"/g, '')) : fallbackName;
  const blobUrl = URL.createObjectURL(res.data);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(blobUrl);
}

/** Lấy thông báo lỗi thân thiện từ response của server. */
export function errorMessage(err) {
  const fromServer = err.response?.data?.error;
  if (fromServer?.details?.length) return fromServer.details.map((d) => d.message).join('; ');
  if (fromServer?.message) return fromServer.message;
  return err.request ? 'Không kết nối được máy chủ' : err.message;
}

export default http;
