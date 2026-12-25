import { useEffect, useState } from 'react';
import { interviewsApi } from '../../api/interviews.js';
import { errorMessage } from '../../api/http.js';
import { useAuth } from '../../context/AuthContext.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import Pagination from '../../components/Pagination.jsx';
import { AlertBanner, EmptyState, LoadingSkeleton } from '../../components/StateBlock.jsx';
import { formatDateTime } from '../../utils/format.js';

const LIMIT = 10;

export default function CompanyInterviews() {
  const { activeCompanyId, activeMembership } = useAuth();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState(null);
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  useEffect(() => {
    if (!activeCompanyId) return;
    let cancelled = false;
    setLoading(true);
    const params = { page, limit: LIMIT };
    if (statusFilter) params.status = statusFilter;

    interviewsApi
      .listByCompany(activeCompanyId, params)
      .then((res) => {
        if (cancelled) return;
        setItems(res.data);
        setTotal(res.total);
      })
      .catch((err) => !cancelled && setFeedback({ type: 'error', message: errorMessage(err) }))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [activeCompanyId, page, statusFilter, reloadKey]);

  const openDetail = async (id) => {
    try {
      setDetail(await interviewsApi.getByCompany(activeCompanyId, id));
    } catch (err) {
      setFeedback({ type: 'error', message: errorMessage(err) });
    }
  };

  const updateStatus = async (interview, status) => {
    if (status === 'cancelled' && !window.confirm(`Hủy buổi phỏng vấn "${interview.title}"?`)) return;
    try {
      const updated = await interviewsApi.updateByCompany(activeCompanyId, interview.id, { status });
      setDetail(updated);
      setFeedback({ type: 'success', message: `Đã cập nhật buổi phỏng vấn sang "${status}".` });
      setReloadKey((k) => k + 1);
    } catch (err) {
      setFeedback({ type: 'error', message: errorMessage(err) });
    }
  };

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Lịch phỏng vấn — {activeMembership?.company_name}</h1>
          <p className="page-subtitle">Theo dõi các vòng phỏng vấn và xem đánh giá từ interviewer.</p>
        </div>
      </div>

      <AlertBanner type={feedback.type || 'info'} message={feedback.message} />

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
            <option value="scheduled">Đã lên lịch</option>
            <option value="completed">Hoàn thành</option>
            <option value="cancelled">Đã hủy</option>
          </select>
        </div>

        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : items.length === 0 ? (
          <EmptyState title="Chưa có lịch phỏng vấn nào" description="Lên lịch phỏng vấn từ màn hình Hồ sơ ứng viên." />
        ) : (
          <div className="split-layout">
            <div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Buổi phỏng vấn & Ứng viên</th>
                      <th>Thời gian</th>
                      <th>Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item) => (
                      <tr
                        key={item.id}
                        className={`clickable${detail?.id === item.id ? ' selected' : ''}`}
                        onClick={() => openDetail(item.id)}
                      >
                        <td>
                          <strong>
                            Vòng {item.round_number}: {item.title}
                          </strong>
                          <div className="muted" style={{ fontSize: '0.8rem' }}>
                            {item.candidate_name} · {item.job_title}
                          </div>
                        </td>
                        <td>{formatDateTime(item.scheduled_at)}</td>
                        <td>
                          <StatusBadge status={item.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination page={page} limit={LIMIT} total={total} onPageChange={setPage} />
            </div>

            <div className="panel stack" style={{ background: 'var(--bg-sidebar)' }}>
              {!detail ? (
                <p className="muted">Chọn một lịch phỏng vấn để xem người tham gia và đánh giá.</p>
              ) : (
                <>
                  <div className="row-inline" style={{ justifyContent: 'space-between' }}>
                    <div>
                      <h2>{detail.title}</h2>
                      <p className="muted" style={{ fontSize: '0.84rem' }}>
                        {detail.candidate_name} · {formatDateTime(detail.scheduled_at)} ({detail.duration_minutes} phút)
                      </p>
                    </div>
                    <StatusBadge status={detail.status} />
                  </div>

                  {detail.location_or_link && (
                    <p style={{ fontSize: '0.86rem' }}>
                      <strong>Link / Địa điểm:</strong> {detail.location_or_link}
                    </p>
                  )}

                  {detail.status === 'scheduled' && (
                    <div className="row-inline">
                      <button type="button" className="success sm" onClick={() => updateStatus(detail, 'completed')}>
                        Đánh dấu hoàn thành
                      </button>
                      <button type="button" className="danger sm" onClick={() => updateStatus(detail, 'cancelled')}>
                        Hủy lịch
                      </button>
                    </div>
                  )}

                  <div className="stack-sm">
                    <h3>Người phỏng vấn được phân công</h3>
                    <div className="chip-list">
                      {(detail.participants ?? []).map((p) => (
                        <span key={p.id} className="chip">
                          {p.interviewer_name} ({p.participant_role}) {p.feedback_id ? '· Đã đánh giá' : '· Chờ đánh giá'}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="stack-sm">
                    <h3>Đánh giá (Feedback)</h3>
                    {(detail.feedback ?? []).length === 0 ? (
                      <p className="muted" style={{ fontSize: '0.85rem' }}>
                        Chưa có đánh giá nào được gửi.
                      </p>
                    ) : (
                      <ul className="timeline">
                        {detail.feedback.map((f) => (
                          <li key={f.id}>
                            <div className="row-inline" style={{ justifyContent: 'space-between' }}>
                              <strong>
                                {f.interviewer_name} · {f.rating}/5
                              </strong>
                              <StatusBadge status={f.recommendation} />
                            </div>
                            {f.strengths && <p style={{ marginTop: 4 }}>Điểm mạnh: {f.strengths}</p>}
                            {f.weaknesses && <p>Điểm cần cải thiện: {f.weaknesses}</p>}
                            <p style={{ marginTop: 4 }}>{f.comments}</p>
                          </li>
                        ))}
                      </ul>
                    )}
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
