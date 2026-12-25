import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function Dashboard() {
  const { user, activeMembership, hasGlobalRole, hasCompanyRole, hasAnyInterviewerRole } = useAuth();

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Xin chào, {user.name}</h1>
          <p className="page-subtitle">
            Email: {user.email} · Vai trò hệ thống: {(user.roles ?? []).join(', ') || 'Nhân sự công ty'}
            {activeMembership ? ` · Công ty đang chọn: ${activeMembership.company_name}` : ''}
          </p>
        </div>
      </div>

      <div className="panel stack">
        <h2>Lối tắt làm việc theo vai trò</h2>
        <div className="row-inline">
          <Link to="/jobs" className="btn">
            Tìm việc làm đang tuyển
          </Link>
          {hasGlobalRole('candidate') && (
            <>
              <Link to="/candidate/profile" className="btn secondary">
                Hồ sơ & CV của tôi
              </Link>
              <Link to="/candidate/applications" className="btn secondary">
                Đơn ứng tuyển của tôi
              </Link>
              <Link to="/candidate/offers" className="btn secondary">
                Đề nghị nhận việc (Offers)
              </Link>
            </>
          )}
          {hasCompanyRole('company_admin', 'recruiter') && (
            <>
              <Link to="/company/jobs" className="btn secondary">
                Quản lý tin tuyển dụng
              </Link>
              <Link to="/company/applications" className="btn secondary">
                Xử lý hồ sơ ứng viên
              </Link>
              <Link to="/company/interviews" className="btn secondary">
                Lịch phỏng vấn công ty
              </Link>
              <Link to="/company/offers" className="btn secondary">
                Quản lý Offer
              </Link>
            </>
          )}
          {hasAnyInterviewerRole && (
            <Link to="/interviewer/interviews" className="btn secondary">
              Phỏng vấn được phân công
            </Link>
          )}
          {hasGlobalRole('platform_admin') && (
            <>
              <Link to="/admin/companies" className="btn secondary">
                Quản lý công ty
              </Link>
              <Link to="/admin/categories" className="btn secondary">
                Danh mục việc làm
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
