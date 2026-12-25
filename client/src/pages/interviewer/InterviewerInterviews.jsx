import { useEffect, useState } from 'react';
import { interviewsApi } from '../../api/interviews.js';
import { applicationsApi } from '../../api/applications.js';
import { errorMessage } from '../../api/http.js';
import StatusBadge from '../../components/StatusBadge.jsx';
import Pagination from '../../components/Pagination.jsx';
import { AlertBanner, EmptyState, LoadingSkeleton } from '../../components/StateBlock.jsx';
import { formatDateTime } from '../../utils/format.js';

const LIMIT = 10;
const EMPTY_FB = { rating: 4, recommendation: 'hire', strengths: '', weaknesses: '', comments: '' };

export default function InterviewerInterviews() {
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const [selected, setSelected] = useState(null);
  const [fbList, setFbList] = useState([]);
  const [form, setForm] = useState(EMPTY_FB);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    interviewsApi
      .listAssigned({ page, limit: LIMIT })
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
  }, [page, reloadKey]);

  const openInterview = async (item) => {
    setSelected(item);
    setForm(EMPTY_FB);
    setFeedback({ type: '', message: '' });
    try {
      const res = await interviewsApi.listFeedback(item.id);
      setFbList(res.data);
    } catch (err) {
      setFbList([]);
      setFeedback({ type: 'error', message: errorMessage(err) });
    }
  };

  const onSubmitFeedback = async (e) => {
    e.preventDefault();
    if (!selected) return;
    setSubmitting(true);
    setFeedback({ type: '', message: '' });
    try {
      await interviewsApi.submitFeedback(selected.id, {
        ...form,
        rating: Number(form.rating),
        strengths: form.strengths || null,
        weaknesses: form.weaknesses || null,
      });
      setFeedback({ type: 'success', message: 'Đã gửi đánh giá phỏng vấn thành công.' });
      setReloadKey((k) => k + 1);
      const res = await interviewsApi.listFeedback(selected.id);
      setFbList(res.data);
      setSelected((prev) => (prev ? { ...prev, my_feedback_id: true } : null));
    } catch (err) {
      setFeedback({ type: 'error', message: errorMessage(err) });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Lịch phỏng vấn được phân công</h1>
          <p className="page-subtitle">Xem ứng viên, tải CV và gửi đánh giá cho các buổi phỏng vấn bạn được giao.</p>
        </div>
      </div>

      <AlertBanner type={feedback.type || 'info'} message={feedback.message} />

      <div className="panel">
        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : items.length === 0 ? (
          <EmptyState
            title="Chưa có lịch phỏng vấn nào được phân công"
            description="Khi Recruiter phân công bạn vào một buổi phỏng vấn, lịch sẽ hiển thị tại đây."
          />
        ) : (
          <div className="split-layout">
            <div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Buổi phỏng vấn & Ứng viên</th>
                      <th>Thời gian</th>
                      <th>Đánh giá</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item) => (
                      <tr
                        key={item.id}
                        className={`clickable${selected?.id === item.id ? ' selected' : ''}`}
                        onClick={() => openInterview(item)}
                      >
                        <td>
                          <strong>{item.title}</strong>
                          <div className="muted" style={{ fontSize: '0.8rem' }}>
                            {item.candidate_name} · {item.job_title} ({item.company_name})
                          </div>
                        </td>
                        <td>{formatDateTime(item.scheduled_at)}</td>
                        <td>
                          {item.my_feedback_id ? (
                            <StatusBadge status={item.my_recommendation} />
                          ) : (
                            <span className="badge warn">Chưa gửi</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination page={page} limit={LIMIT} total={total} onPageChange={setPage} />
            </div>

            <div className="panel stack" style={{ background: 'var(--bg-sidebar)' }}>
              {!selected ? (
                <p className="muted">Chọn một buổi phỏng vấn bên trái để xem chi tiết và gửi đánh giá.</p>
              ) : (
                <>
                  <div className="row-inline" style={{ justifyContent: 'space-between' }}>
                    <div>
                      <h2>{selected.title}</h2>
                      <p className="muted" style={{ fontSize: '0.84rem' }}>
                        {selected.candidate_name} · {selected.job_title}
                      </p>
                    </div>
                    <StatusBadge status={selected.status} />
                  </div>

                  <div>
                    <button
                      type="button"
                      className="secondary sm"
                      onClick={() => applicationsApi.downloadResumeSnapshot(selected.application_id, 'candidate-cv.pdf')}
                    >
                      Tải CV ứng viên
                    </button>
                  </div>

                  {!selected.my_feedback_id && selected.status !== 'cancelled' && (
                    <form className="panel stack-sm" onSubmit={onSubmitFeedback}>
                      <h3>Gửi đánh giá của bạn</h3>
                      <div className="form-grid">
                        <label className="field">
                          Điểm đánh giá (1–5)
                          <input
                            type="number"
                            min={1}
                            max={5}
                            value={form.rating}
                            onChange={(e) => setForm({ ...form, rating: e.target.value })}
                            required
                          />
                        </label>
                        <label className="field">
                          Đề xuất
                          <select
                            value={form.recommendation}
                            onChange={(e) => setForm({ ...form, recommendation: e.target.value })}
                          >
                            <option value="strong_hire">Strong Hire</option>
                            <option value="hire">Hire</option>
                            <option value="neutral">Neutral</option>
                            <option value="no_hire">No Hire</option>
                          </select>
                        </label>
                      </div>
                      <label className="field">
                        Điểm mạnh
                        <input
                          value={form.strengths}
                          onChange={(e) => setForm({ ...form, strengths: e.target.value })}
                        />
                      </label>
                      <label className="field">
                        Điểm cần cải thiện
                        <input
                          value={form.weaknesses}
                          onChange={(e) => setForm({ ...form, weaknesses: e.target.value })}
                        />
                      </label>
                      <label className="field">
                        Nhận xét chi tiết
                        <textarea
                          value={form.comments}
                          onChange={(e) => setForm({ ...form, comments: e.target.value })}
                          required
                          minLength={5}
                        />
                      </label>
                      <button type="submit" disabled={submitting}>
                        {submitting ? 'Đang gửi...' : 'Gửi đánh giá'}
                      </button>
                    </form>
                  )}

                  <div className="stack-sm">
                    <h3>Đánh giá đã gửi ({fbList.length})</h3>
                    {fbList.length === 0 ? (
                      <p className="muted" style={{ fontSize: '0.84rem' }}>
                        Chưa có đánh giá nào.
                      </p>
                    ) : (
                      <ul className="timeline">
                        {fbList.map((f) => (
                          <li key={f.id}>
                            <div className="row-inline" style={{ justifyContent: 'space-between' }}>
                              <strong>
                                {f.interviewer_name} · {f.rating}/5
                              </strong>
                              <StatusBadge status={f.recommendation} />
                            </div>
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
