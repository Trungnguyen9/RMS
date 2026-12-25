import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { errorMessage } from '../api/http.js';
import { AlertBanner } from '../components/StateBlock.jsx';

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (user) return <Navigate to="/dashboard" replace />;

  const onChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(form);
      navigate('/dashboard');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-wrap">
      <form className="auth-card" onSubmit={onSubmit}>
        <div>
          <h1>Đăng nhập RMS</h1>
          <p className="page-subtitle">Nền tảng quản lý tuyển dụng đa công ty</p>
        </div>
        <AlertBanner type="error" message={error} />
        <label className="field">
          Email
          <input name="email" type="email" value={form.email} onChange={onChange} required autoFocus />
        </label>
        <label className="field">
          Mật khẩu
          <input name="password" type="password" value={form.password} onChange={onChange} required />
        </label>
        <button type="submit" disabled={submitting}>
          {submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
        </button>
        <div className="row-inline" style={{ justifyContent: 'space-between', fontSize: '0.85rem' }}>
          <Link to="/register">Tạo tài khoản ứng viên</Link>
          <Link to="/jobs">Xem việc làm công khai</Link>
        </div>
      </form>
    </div>
  );
}
