import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { dashboardApi } from '../api/dashboard.js';
import { errorMessage } from '../api/http.js';
import StatusBadge from '../components/StatusBadge.jsx';
import Pagination from '../components/Pagination.jsx';
import { AlertBanner, EmptyState, LoadingSkeleton } from '../components/StateBlock.jsx';
import { formatDateTime } from '../utils/format.js';

const LOG_LIMIT = 8;

export default function Dashboard() {
  const { user, activeCompanyId, activeMembership, hasGlobalRole, hasCompanyRole, hasAnyInterviewerRole } = useAuth();
  const isPlatformAdmin = hasGlobalRole('platform_admin');
  const isCompanyStaff = hasCompanyRole('company_admin', 'recruiter') && Boolean(activeCompanyId);

  const [stats, setStats] = useState(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [logs, setLogs] = useState([]);
  const [logsTotal, setLogsTotal] = useState(0);
  const [logPage, setLogPage] = useState(1);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isCompanyStaff && !isPlatformAdmin) {
      setStats(null);
      return;
    }
    let cancelled = false;
    setStatsLoading(true);
    setError('');
    const statsReq = isCompanyStaff
      ? dashboardApi.getCompanyStats(activeCompanyId)
      : dashboardApi.getPlatformStats();
    const logsReq = isCompanyStaff
      ? dashboardApi.listCompanyEmailLogs(activeCompanyId, { page: logPage, limit: LOG_LIMIT })
      : dashboardApi.listAdminEmailLogs({ page: logPage, limit: LOG_LIMIT });

    Promise.all([statsReq, logsReq])
      .then(([s, l]) => {
        if (cancelled) return;
        setStats(s);
        setLogs(l.data);
        setLogsTotal(l.total);
      })
      .catch((err) => !cancelled && setError(errorMessage(err)))
      .finally(() => !cancelled && setStatsLoading(false));

    return () => {
      cancelled = true;
    };
  }, [isCompanyStaff, isPlatformAdmin, activeCompanyId, logPage]);

  const maxStatusCount = Math.max(1, ...(stats?.applications_by_status ?? []).map((x) => x.count));

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>
            Tổng quan{' '}
            {isCompanyStaff ? `— ${activeMembership?.company_name}` : isPlatformAdmin ? '— Toàn nền tảng' : ''}
          </h1>
          <p className="page-subtitle">
            Xin chào {user.name} ({user.email}).
            {isCompanyStaff
              ? ' Số liệu tổng hợp trực tiếp từ MySQL cho công ty đang chọn.'
              : isPlatformAdmin
                ? ' Số liệu tổng hợp toàn hệ thống RMS.'
                : ' Chọn chức năng tương ứng bên dưới để bắt đầu làm việc.'}
          </p>
        </div>
      </div>

      <AlertBanner type="error" message={error} />

      {(isCompanyStaff || isPlatformAdmin) && (
        <>
          {statsLoading || !stats ? (
            <div className="panel">
              <LoadingSkeleton rows={5} />
            </div>
          ) : (
            <>
              <div className="stats-grid">
                {isPlatformAdmin && !isCompanyStaff && (
                  <>
                    <div className="stat-tile">
                      <div className="stat-label">Công ty đang hoạt động</div>
                      <div className="stat-value">
                        {stats.active_companies} / {stats.total_companies}
                      </div>
                    </div>
                    <div className="stat-tile">
                      <div className="stat-label">Tổng tài khoản</div>
                      <div className="stat-value">{stats.total_users}</div>
                    </div>
                  </>
                )}
                <div className="stat-tile">
                  <div className="stat-label">Tin tuyển dụng đang mở</div>
                  <div className="stat-value">
                    {stats.open_jobs} / {stats.total_jobs}
                  </div>
                </div>
                <div className="stat-tile">
                  <div className="stat-label">Tổng đơn ứng tuyển</div>
                  <div className="stat-value">{stats.total_applications}</div>
                </div>
                <div className="stat-tile">
                  <div className="stat-label">Phỏng vấn sắp tới</div>
                  <div className="stat-value">{stats.upcoming_interviews_count}</div>
                </div>
                <div className="stat-tile">
                  <div className="stat-label">Offer đã gửi / Chấp nhận</div>
                  <div className="stat-value">
                    {stats.offers_sent} / {stats.offers_accepted}
                  </div>
                </div>
                <div className="stat-tile">
                  <div className="stat-label">Tỷ lệ chấp nhận Offer</div>
                  <div className="stat-value">{stats.offer_acceptance_rate}%</div>
                </div>
              </div>

              <div className="split-layout">
                <div className="panel stack-sm">
                  <h2>Đơn ứng tuyển theo trạng thái</h2>
                  {stats.applications_by_status.length === 0 ? (
                    <EmptyState title="Chưa có dữ liệu đơn ứng tuyển" />
                  ) : (
                    <div className="stack-sm">
                      {stats.applications_by_status.map((item) => (
                        <div key={item.status} className="stack-sm" style={{ gap: 4 }}>
                          <div className="row-inline" style={{ justifyContent: 'space-between' }}>
                            <StatusBadge status={item.status} />
                            <strong>{item.count}</strong>
                          </div>
                          <div style={{ height: 8, background: 'var(--bg-subtle)', borderRadius: 4, overflow: 'hidden' }}>
                            <div
                              style={{
                                height: '100%',
                                width: `${Math.round((item.count / maxStatusCount) * 100)}%`,
                                background: 'var(--accent)',
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="panel stack-sm">
                  <h2>Đơn mới trong 14 ngày gần đây</h2>
                  {stats.new_applications_over_time.length === 0 ? (
                    <EmptyState title="Chưa có đơn mới trong 14 ngày qua" />
                  ) : (
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>Ngày</th>
                            <th>Số đơn mới</th>
                          </tr>
                        </thead>
                        <tbody>
                          {stats.new_applications_over_time.map((d) => (
                            <tr key={d.day}>
                              <td>{d.day}</td>
                              <td>
                                <strong>{d.count}</strong>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>

              {isCompanyStaff && stats.upcoming_interviews?.length > 0 && (
                <div className="panel stack-sm">
                  <h2>Lịch phỏng vấn sắp tới</h2>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Buổi phỏng vấn</th>
                          <th>Ứng viên & Vị trí</th>
                          <th>Thời gian</th>
                          <th>Hình thức</th>
                        </tr>
                      </thead>
                      <tbody>
                        {stats.upcoming_interviews.map((iv) => (
                          <tr key={iv.id}>
                            <td>
                              <strong>{iv.title}</strong>
                            </td>
                            <td>
                              {iv.candidate_name} · {iv.job_title}
                            </td>
                            <td>{formatDateTime(iv.scheduled_at)}</td>
                            <td>
                              <span className="chip">{iv.mode}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="panel stack-sm">
                <h2>Nhật ký gửi Email (Email Logs)</h2>
                {logs.length === 0 ? (
                  <EmptyState title="Chưa có email nào được ghi nhận" />
                ) : (
                  <>
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>Sự kiện</th>
                            <th>Người nhận & Tiêu đề</th>
                            <th>Trạng thái</th>
                            <th>Thời điểm</th>
                          </tr>
                        </thead>
                        <tbody>
                          {logs.map((log) => (
                            <tr key={log.id}>
                              <td>
                                <span className="chip">{log.event_type}</span>
                              </td>
                              <td>
                                <strong>{log.recipient_email}</strong>
                                <div className="muted" style={{ fontSize: '0.8rem' }}>
                                  {log.subject}
                                </div>
                                {log.error_message && (
                                  <div style={{ color: 'var(--danger-ink)', fontSize: '0.78rem' }}>
                                    Lỗi: {log.error_message}
                                  </div>
                                )}
                              </td>
                              <td>
                                <StatusBadge status={log.status} />
                              </td>
                              <td>{formatDateTime(log.sent_at || log.created_at)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <Pagination page={logPage} limit={LOG_LIMIT} total={logsTotal} onPageChange={setLogPage} />
                  </>
                )}
              </div>
            </>
          )}
        </>
      )}

      <div className="panel stack-sm">
        <h2>Lối tắt nhanh</h2>
        <div className="row-inline">
          <Link to="/jobs" className="btn">
            Việc làm đang tuyển
          </Link>
          {hasGlobalRole('candidate') && (
            <>
              <Link to="/candidate/profile" className="btn secondary">
                Hồ sơ & CV
              </Link>
              <Link to="/candidate/applications" className="btn secondary">
                Đơn ứng tuyển
              </Link>
              <Link to="/candidate/offers" className="btn secondary">
                Đề nghị nhận việc
              </Link>
            </>
          )}
          {hasCompanyRole('company_admin', 'recruiter') && (
            <>
              <Link to="/company/jobs" className="btn secondary">
                Quản lý tin tuyển dụng
              </Link>
              <Link to="/company/applications" className="btn secondary">
                Hồ sơ ứng viên
              </Link>
            </>
          )}
          {hasAnyInterviewerRole && (
            <Link to="/interviewer/interviews" className="btn secondary">
              Phỏng vấn được phân công
            </Link>
          )}
          {isPlatformAdmin && (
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
