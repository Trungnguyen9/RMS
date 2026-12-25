import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function Layout() {
  const {
    user,
    logout,
    activeCompanyId,
    setActiveCompanyId,
    activeMembership,
    hasGlobalRole,
    hasCompanyRole,
    hasAnyInterviewerRole,
  } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const memberships = user?.memberships ?? [];
  const isCandidate = hasGlobalRole('candidate');
  const isPlatformAdmin = hasGlobalRole('platform_admin');
  const isRecruiterOrAdmin = hasCompanyRole('company_admin', 'recruiter');
  const isCompanyAdmin = hasCompanyRole('company_admin');

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link to="/jobs" className="brand">
          <span className="brand-mark">R</span>
          <span>RMS Platform</span>
        </Link>

        {user && memberships.length > 0 && (
          <div className="company-switcher">
            <label htmlFor="company-select">Công ty đang làm việc</label>
            <select
              id="company-select"
              value={activeCompanyId ?? ''}
              onChange={(e) => setActiveCompanyId(e.target.value)}
            >
              {memberships.map((m) => (
                <option key={m.company_id} value={m.company_id}>
                  {m.company_name}
                </option>
              ))}
            </select>
            {activeMembership && (
              <div className="chip-list">
                {activeMembership.roles.map((r) => (
                  <span key={r} className="chip">
                    {r}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        <nav className="stack-sm" aria-label="Điều hướng chính">
          <div className="nav-group">
            <span className="nav-group-title">Khám phá</span>
            <NavLink to="/jobs" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
              Việc làm đang tuyển
            </NavLink>
            {user && (
              <NavLink to="/dashboard" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
                Tổng quan
              </NavLink>
            )}
          </div>

          {isCandidate && (
            <div className="nav-group">
              <span className="nav-group-title">Ứng viên</span>
              <NavLink to="/candidate/profile" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
                Hồ sơ & CV
              </NavLink>
              <NavLink
                to="/candidate/applications"
                className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
              >
                Đơn ứng tuyển
              </NavLink>
              <NavLink to="/candidate/offers" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
                Đề nghị nhận việc
              </NavLink>
            </div>
          )}

          {isRecruiterOrAdmin && (
            <div className="nav-group">
              <span className="nav-group-title">Tuyển dụng công ty</span>
              <NavLink to="/company/jobs" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
                Quản lý tin tuyển dụng
              </NavLink>
              <NavLink to="/company/applications" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
                Hồ sơ ứng viên
              </NavLink>
              <NavLink to="/company/interviews" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
                Lịch phỏng vấn
              </NavLink>
              <NavLink to="/company/offers" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
                Quản lý Offer
              </NavLink>
              {isCompanyAdmin && (
                <NavLink to="/company/members" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
                  Công ty & Thành viên
                </NavLink>
              )}
            </div>
          )}

          {hasAnyInterviewerRole && (
            <div className="nav-group">
              <span className="nav-group-title">Phỏng vấn</span>
              <NavLink
                to="/interviewer/interviews"
                className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
              >
                Lịch được phân công
              </NavLink>
            </div>
          )}

          {isPlatformAdmin && (
            <div className="nav-group">
              <span className="nav-group-title">Quản trị nền tảng</span>
              <NavLink to="/admin/companies" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
                Quản lý công ty
              </NavLink>
              <NavLink to="/admin/categories" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
                Danh mục việc làm
              </NavLink>
            </div>
          )}
        </nav>

        <div className="sidebar-footer">
          {user ? (
            <>
              <div className="user-meta">
                <strong>{user.name}</strong>
                <span>{user.email}</span>
              </div>
              <button type="button" className="secondary sm" onClick={handleLogout}>
                Đăng xuất
              </button>
            </>
          ) : (
            <div className="stack-sm">
              <Link to="/login" className="btn sm">
                Đăng nhập
              </Link>
              <Link to="/register" className="btn secondary sm">
                Đăng ký ứng viên
              </Link>
            </div>
          )}
        </div>
      </aside>

      <div className="main-area">
        <main className="main-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
