import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { applicationsApi } from '../../api/applications.js';
import { errorMessage } from '../../api/http.js';
import StatusBadge from '../../components/StatusBadge.jsx';
import Pagination from '../../components/Pagination.jsx';
import { AlertBanner, EmptyState, LoadingSkeleton } from '../../components/StateBlock.jsx';
import { formatDateTime } from '../../utils/format.js';

const WITHDRAWABLE = new Set(['pending', 'reviewing', 'shortlisted', 'interviewing']);
const LIMIT = 10;

export default function CandidateApplications() {
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [apps, setApps] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    const params = { page, limit: LIMIT };
    if (statusFilter) params.status = statusFilter;

    applicationsApi
      .listMine(params)
      .then((res) => {
        if (cancelled) return;
        setApps(res.data);
        setTotal(res.total);
      })
      .catch((err) => !cancelled && setError(errorMessage(err)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [page, statusFilter, reloadKey]);

  const openDetail = async (id) => {
    setDetailLoading(true);
    setError('');
    try {
      setDetail(await applicationsApi.getMine(id));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setDetailLoading(false);
    }
  };

  const onWithdraw = async (app) => {
    if (!window.confirm(`Bạn chắc chắn muốn rút hồ sơ ứng tuyển vị trí "${app.job_title}"?`)) return;
    setWithdrawing(true);
    setError('');
    setSuccess('');
    try {
      const updated = await applicationsApi.withdraw(app.id, { note: 'Ứng viên tự rút hồ sơ' });
      setDetail(updated);
      setSuccess('Đã rút hồ sơ ứng tuyển.');
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setWithdrawing(false);
    }
  };

  const onDownloadCv = async (app) => {
    try {
      await applicationsApi.downloadResumeSnapshot(app.id, app.resume_original_name);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Đơn ứng tuyển của tôi</h1>
          <p className="page-subtitle">Theo dõi trạng thái, lịch sử xử lý và bản chụp CV đã nộp.</p>
        </div>
        <Link to="/jobs" className="btn">
          Tìm thêm việc làm
        </Link>
      </div>

      <AlertBanner type="error" message={error} />
      <AlertBanner type="success" message={success} />

      <div className="panel">
        <div className="toolbar">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Tất cả trạng thái</option>
            <option value="pending">Chờ duyệt</option>
            <option value="reviewing">Đang xem xét</option>
            <option value="shortlisted">Danh sách ngắn</option>
            <option value="interviewing">Đang phỏng vấn</option>
            <option value="offered">Đã gửi offer</option>
            <option value="hired">Đã tuyển</option>
            <option value="rejected">Từ chối</option>
            <option value="withdrawn">Đã rút</option>
          </select>
        </div>

        {loading ? (
          <LoadingSkeleton rows={5} />
        ) : apps.length === 0 ? (
          <EmptyState
            title="Chưa có đơn ứng tuyển nào"
            description="Hãy khám phá các tin tuyển dụng đang mở và nộp hồ sơ ngay."
            action={
              <Link to="/jobs" className="btn sm">
                Xem việc làm đang tuyển
              </Link>
            }
          />
        ) : (
          <div className="split-layout">
            <div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Vị trí & Công ty</th>
                      <th>Trạng thái</th>
                      <th>Ngày nộp</th>
                    </tr>
                  </thead>
                  <tbody>
                    {apps.map((app) => (
                      <tr
                        key={app.id}
                        className={`clickable${detail?.id === app.id ? ' selected' : ''}`}
                        onClick={() => openDetail(app.id)}
                      >
                        <td>
                          <strong>{app.job_title}</strong>
                          <div className="muted" style={{ fontSize: '0.82rem' }}>
                            {app.company_name}
                          </div>
                        </td>
                        <td>
                          <StatusBadge status={app.status} />
                        </td>
                        <td>{formatDateTime(app.applied_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination page={page} limit={LIMIT} total={total} onPageChange={setPage} />
            </div>

            <div className="panel stack" style={{ background: 'var(--bg-sidebar)' }}>
              {detailLoading ? (
                <LoadingSkeleton rows={4} />
              ) : !detail ? (
                <p className="muted">Chọn một đơn ứng tuyển bên trái để xem chi tiết và lịch sử trạng thái.</p>
              ) : (
                <>
                  <div className="row-inline" style={{ justifyContent: 'space-between' }}>
                    <div>
                      <h2>{detail.job_title}</h2>
                      <p className="muted" style={{ fontSize: '0.85rem' }}>
                        {detail.company_name} · Nộp lúc {formatDateTime(detail.applied_at)}
                      </p>
                    </div>
                    <StatusBadge status={detail.status} />
                  </div>

                  {detail.cover_letter && (
                    <div>
                      <h3>Thư giới thiệu</h3>
                      <p style={{ fontSize: '0.88rem', marginTop: 4 }}>{detail.cover_letter}</p>
                    </div>
                  )}

                  <div className="row-inline">
                    <button type="button" className="secondary sm" onClick={() => onDownloadCv(detail)}>
                      Tải CV đã nộp ({detail.resume_original_name})
                    </button>
                    {WITHDRAWABLE.has(detail.status) && (
                      <button
                        type="button"
                        className="danger sm"
                        disabled={withdrawing}
                        onClick={() => onWithdraw(detail)}
                      >
                        {withdrawing ? 'Đang rút...' : 'Rút hồ sơ'}
                      </button>
                    )}
                  </div>

                  <div className="stack-sm">
                    <h3>Lịch sử trạng thái</h3>
                    <ul className="timeline">
                      {(detail.status_histories ?? []).map((h) => (
                        <li key={h.id}>
                          <div className="row-inline" style={{ justifyContent: 'space-between' }}>
                            <div className="row-inline">
                              {h.from_status && (
                                <>
                                  <StatusBadge status={h.from_status} />
                                  <span>→</span>
                                </>
                              )}
                              <StatusBadge status={h.to_status} />
                            </div>
                            <span className="muted" style={{ fontSize: '0.78rem' }}>
                              {formatDateTime(h.created_at)}
                            </span>
                          </div>
                          {h.note && <p style={{ marginTop: 6 }}>{h.note}</p>}
                          <span className="muted" style={{ fontSize: '0.78rem' }}>
                            Bởi: {h.changed_by_name}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
