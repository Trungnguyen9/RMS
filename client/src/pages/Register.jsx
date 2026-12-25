import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { errorMessage } from '../api/http.js';
import { AlertBanner } from '../components/StateBlock.jsx';

export default function Register() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (user) return <Navigate to="/dashboard" replace />;

  const onChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await register(form);
      navigate('/candidate/profile');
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
          <h1>Đăng ký tài khoản</h1>
          <p className="page-subtitle">Tài khoản mới mặc định có vai trò ứng viên (candidate)</p>
        </div>
        <AlertBanner type="error" message={error} />
        <label className="field">
          Họ và tên
          <input name="name" value={form.name} onChange={onChange} required maxLength={100} autoFocus />
        </label>
        <label className="field">
          Email
          <input name="email" type="email" value={form.email} onChange={onChange} required />
        </label>
        <label className="field">
          Mật khẩu (8–72 ký tự)
          <input
            name="password"
            type="password"
            value={form.password}
            onChange={onChange}
            required
            minLength={8}
            maxLength={72}
          />
        </label>
        <button type="submit" disabled={submitting}>
          {submitting ? 'Đang tạo tài khoản...' : 'Tạo tài khoản'}
        </button>
        <div className="row-inline" style={{ justifyContent: 'space-between', fontSize: '0.85rem' }}>
          <Link to="/login">Đã có tài khoản? Đăng nhập</Link>
          <Link to="/jobs">Xem việc làm</Link>
        </div>
      </form>
    </div>
  );
}
