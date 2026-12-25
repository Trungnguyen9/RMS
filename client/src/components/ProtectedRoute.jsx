import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { LoadingSkeleton } from './StateBlock.jsx';

export default function ProtectedRoute({ globalRoles, companyRoles, requireInterviewer = false }) {
  const { user, loading, hasGlobalRole, hasCompanyRole, hasAnyInterviewerRole } = useAuth();

  if (loading) {
    return (
      <div className="main-content">
        <div className="panel">
          <LoadingSkeleton rows={4} />
        </div>
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;

  let allowed = true;
  if (globalRoles?.length) {
    allowed = hasGlobalRole(...globalRoles);
  } else if (companyRoles?.length) {
    allowed = hasCompanyRole(...companyRoles);
  } else if (requireInterviewer) {
    allowed = hasAnyInterviewerRole;
  }

  if (!allowed) {
    return (
      <div className="panel">
        <h2>Không đủ quyền truy cập (403)</h2>
        <p className="page-subtitle">
          Tài khoản hoặc công ty bạn đang chọn không có quyền truy cập trang này. Hãy chuyển sang công ty phù hợp hoặc
          đăng nhập bằng tài khoản khác.
        </p>
      </div>
    );
  }

  return <Outlet />;
}
