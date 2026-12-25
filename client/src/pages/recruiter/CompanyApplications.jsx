import { useEffect, useState } from 'react';
import { applicationsApi } from '../../api/applications.js';
import { interviewsApi } from '../../api/interviews.js';
import { offersApi } from '../../api/offers.js';
import { companiesApi } from '../../api/companies.js';
import { errorMessage } from '../../api/http.js';
import { useAuth } from '../../context/AuthContext.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import Pagination from '../../components/Pagination.jsx';
import { AlertBanner, EmptyState, LoadingSkeleton } from '../../components/StateBlock.jsx';
import { formatDateTime } from '../../utils/format.js';

const LIMIT = 10;
const TRANSITIONS = {
  pending: ['reviewing', 'shortlisted', 'rejected'],
  reviewing: ['shortlisted', 'interviewing', 'rejected'],
  shortlisted: ['interviewing', 'offered', 'rejected'],
  interviewing: ['offered', 'rejected'],
  offered: ['rejected'],
  hired: [],
  rejected: [],
  withdrawn: [],
};

export default function CompanyApplications() {
  const { activeCompanyId, activeMembership } = useAuth();
  const [filters, setFilters] = useState({ page: 1, search: '', status: '' });
  const [reloadKey, setReloadKey] = useState(0);
  const [apps, setApps] = useState([]);
  const [total, setTotal] = useState(0);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);

  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  // Inline forms
  const [statusNote, setStatusNote] = useState('');
  const [showInterviewForm, setShowInterviewForm] = useState(false);
  const [intForm, setIntForm] = useState({
    title: 'Technical Interview',
    scheduled_at: new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 16),
    duration_minutes: 60,
    mode: 'online',
    location_or_link: 'https://meet.example.com/room',
    interviewer_ids: [],
  });

  const [showOfferForm, setShowOfferForm] = useState(false);
  const [offerForm, setOfferForm] = useState({
    salary_amount: '25000000',
    currency: 'VND',
    start_date: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
    expires_at: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 16),
    benefits: 'Bảo hiểm sức khỏe, thưởng tháng 13',
    notes: '',
    send_now: true,
  });

  useEffect(() => {
    if (!activeCompanyId) return;
    companiesApi
      .listMemberships(activeCompanyId, { page: 1, limit: 100, status: 'active' })
      .then((res) => setMembers(res.data))
      .catch(() => {});
  }, [activeCompanyId]);

  useEffect(() => {
    if (!activeCompanyId) return;
    let cancelled = false;
    setLoading(true);
    const params = { page: filters.page, limit: LIMIT };
    if (filters.search.trim()) params.search = filters.search.trim();
    if (filters.status) params.status = filters.status;

    applicationsApi
      .listByCompany(activeCompanyId, params)
      .then((res) => {
        if (cancelled) return;
        setApps(res.data);
        setTotal(res.total);
      })
      .catch((err) => !cancelled && setFeedback({ type: 'error', message: errorMessage(err) }))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [activeCompanyId, filters, reloadKey]);

  const openDetail = async (id) => {
    setDetailLoading(true);
    setShowInterviewForm(false);
    setShowOfferForm(false);
    setFeedback({ type: '', message: '' });
    try {
      setDetail(await applicationsApi.getByCompany(activeCompanyId, id));
    } catch (err) {
      setFeedback({ type: 'error', message: errorMessage(err) });
    } finally {
      setDetailLoading(false);
    }
  };

  const onTransition = async (nextStatus) => {
    if (!detail) return;
    setActionBusy(true);
    setFeedback({ type: '', message: '' });
    try {
      const updated = await applicationsApi.updateStatus(activeCompanyId, detail.id, {
        status: nextStatus,
        note: statusNote || null,
      });
      setDetail(updated);
      setStatusNote('');
      setFeedback({ type: 'success', message: `Đã chuyển trạng thái hồ sơ sang "${nextStatus}".` });
      setReloadKey((k) => k + 1);
    } catch (err) {
      setFeedback({ type: 'error', message: errorMessage(err) });
    } finally {
      setActionBusy(false);
    }
  };

  const onScheduleInterview = async (e) => {
    e.preventDefault();
    if (!detail) return;
    if (intForm.interviewer_ids.length === 0) {
      return setFeedback({ type: 'error', message: 'Vui lòng chọn ít nhất một người phỏng vấn.' });
    }
    setActionBusy(true);
    setFeedback({ type: '', message: '' });
    try {
      await interviewsApi.schedule(activeCompanyId, detail.id, {
        title: intForm.title,
        scheduled_at: new Date(intForm.scheduled_at).toISOString(),
        duration_minutes: Number(intForm.duration_minutes),
        mode: intForm.mode,
        location_or_link: intForm.location_or_link || null,
        participants: intForm.interviewer_ids.map((id, idx) => ({
          company_membership_id: id,
          participant_role: idx === 0 ? 'lead' : 'interviewer',
        })),
      });
      setShowInterviewForm(false);
      setFeedback({ type: 'success', message: 'Đã lên lịch phỏng vấn và phân công người phỏng vấn.' });
      await openDetail(detail.id);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setFeedback({ type: 'error', message: errorMessage(err) });
    } finally {
      setActionBusy(false);
    }
  };

  const onCreateOffer = async (e) => {
    e.preventDefault();
    if (!detail) return;
    setActionBusy(true);
    setFeedback({ type: '', message: '' });
    try {
      await offersApi.create(activeCompanyId, detail.id, {
        salary_amount: Number(offerForm.salary_amount),
        currency: offerForm.currency,
        start_date: offerForm.start_date,
        expires_at: new Date(offerForm.expires_at).toISOString(),
        benefits: offerForm.benefits || null,
        notes: offerForm.notes || null,
        send_now: offerForm.send_now,
      });
      setShowOfferForm(false);
      setFeedback({
        type: 'success',
        message: offerForm.send_now ? 'Đã tạo và gửi Offer cho ứng viên!' : 'Đã lưu Offer ở trạng thái Nháp.',
      });
      await openDetail(detail.id);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setFeedback({ type: 'error', message: errorMessage(err) });
    } finally {
      setActionBusy(false);
    }
  };

  const toggleInterviewer = (id) => {
    setIntForm((p) => ({
      ...p,
      interviewer_ids: p.interviewer_ids.includes(id)
        ? p.interviewer_ids.filter((x) => x !== id)
        : [...p.interviewer_ids, id],
    }));
  };

  const nextTransitions = detail ? TRANSITIONS[detail.status] ?? [] : [];
  const canSchedule = detail && ['reviewing', 'shortlisted', 'interviewing'].includes(detail.status);
  const canOffer = detail && ['shortlisted', 'interviewing', 'offered'].includes(detail.status);

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Hồ sơ ứng tuyển — {activeMembership?.company_name}</h1>
          <p className="page-subtitle">Sàng lọc hồ sơ, tải bản chụp CV, lên lịch phỏng vấn và gửi đề nghị nhận việc.</p>
        </div>
      </div>

      <AlertBanner type={feedback.type || 'info'} message={feedback.message} />

      <div className="panel">
        <div className="toolbar">
          <input
            className="grow"
            placeholder="Tìm theo tên ứng viên, email hoặc vị trí..."
            value={filters.search}
            onChange={(e) => setFilters((p) => ({ ...p, search: e.target.value, page: 1 }))}
          />
          <select
            value={filters.status}
            onChange={(e) => setFilters((p) => ({ ...p, status: e.target.value, page: 1 }))}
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
          <EmptyState title="Chưa có hồ sơ ứng tuyển nào" description="Hồ sơ ứng viên nộp vào tin của công ty sẽ hiển thị tại đây." />
        ) : (
          <div className="split-layout">
            <div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Ứng viên & Vị trí</th>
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
                          <strong>{app.candidate_name}</strong>
                          <div className="muted" style={{ fontSize: '0.8rem' }}>
                            {app.job_title} · {app.candidate_email}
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
              <Pagination
                page={filters.page}
                limit={LIMIT}
                total={total}
                onPageChange={(page) => setFilters((p) => ({ ...p, page }))}
              />
            </div>

            <div className="panel stack" style={{ background: 'var(--bg-sidebar)' }}>
              {detailLoading ? (
                <LoadingSkeleton rows={5} />
              ) : !detail ? (
                <p className="muted">Chọn một hồ sơ ứng viên bên trái để xem chi tiết và xử lý.</p>
              ) : (
                <>
                  <div className="row-inline" style={{ justifyContent: 'space-between' }}>
                    <div>
                      <h2>{detail.candidate_name}</h2>
                      <p className="muted" style={{ fontSize: '0.84rem' }}>
                        {detail.candidate_email} · {detail.job_title}
                      </p>
                    </div>
                    <StatusBadge status={detail.status} />
                  </div>

                  {detail.cover_letter && <p style={{ fontSize: '0.88rem' }}>{detail.cover_letter}</p>}

                  <div className="row-inline">
                    <button
                      type="button"
                      className="secondary sm"
                      onClick={() => applicationsApi.downloadResumeSnapshot(detail.id, detail.resume_original_name)}
                    >
                      Tải CV ({detail.resume_original_name})
                    </button>
                    {canSchedule && (
                      <button
                        type="button"
                        className="sm"
                        onClick={() => {
                          setShowInterviewForm((v) => !v);
                          setShowOfferForm(false);
                        }}
                      >
                        Lên lịch phỏng vấn
                      </button>
                    )}
                    {canOffer && (
                      <button
                        type="button"
                        className="success sm"
                        onClick={() => {
                          setShowOfferForm((v) => !v);
                          setShowInterviewForm(false);
                        }}
                      >
                        Tạo / Gửi Offer
                      </button>
                    )}
                  </div>

                  {nextTransitions.length > 0 && (
                    <div className="stack-sm">
                      <input
                        placeholder="Ghi chú chuyển trạng thái (không bắt buộc)..."
                        value={statusNote}
                        onChange={(e) => setStatusNote(e.target.value)}
                      />
                      <div className="row-inline">
                        {nextTransitions.map((st) => (
                          <button
                            key={st}
                            type="button"
                            className={st === 'rejected' ? 'danger sm' : 'secondary sm'}
                            disabled={actionBusy}
                            onClick={() => onTransition(st)}
                          >
                            Chuyển → {st}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {showInterviewForm && (
                    <form className="panel stack-sm" onSubmit={onScheduleInterview}>
                      <h3>Lên lịch phỏng vấn mới</h3>
                      <label className="field">
                        Tiêu đề
                        <input
                          value={intForm.title}
                          onChange={(e) => setIntForm({ ...intForm, title: e.target.value })}
                          required
                        />
                      </label>
                      <div className="form-grid">
                        <label className="field">
                          Thời gian
                          <input
                            type="datetime-local"
                            value={intForm.scheduled_at}
                            onChange={(e) => setIntForm({ ...intForm, scheduled_at: e.target.value })}
                            required
                          />
                        </label>
                        <label className="field">
                          Hình thức
                          <select value={intForm.mode} onChange={(e) => setIntForm({ ...intForm, mode: e.target.value })}>
                            <option value="online">Online</option>
                            <option value="onsite">Onsite</option>
                            <option value="phone">Phone</option>
                          </select>
                        </label>
                      </div>
                      <label className="field">
                        Link họp / Địa điểm
                        <input
                          value={intForm.location_or_link}
                          onChange={(e) => setIntForm({ ...intForm, location_or_link: e.target.value })}
                        />
                      </label>
                      <div className="field">
                        <span>Chọn người phỏng vấn (thành viên công ty)</span>
                        <div className="chip-list" style={{ marginTop: 4 }}>
                          {members.map((m) => (
                            <label key={m.id} className="checkbox-chip">
                              <input
                                type="checkbox"
                                checked={intForm.interviewer_ids.includes(m.id)}
                                onChange={() => toggleInterviewer(m.id)}
                              />
                              {m.user_name} ({m.roles.join(', ')})
                            </label>
                          ))}
                        </div>
                      </div>
                      <button type="submit" disabled={actionBusy}>
                        {actionBusy ? 'Đang tạo lịch...' : 'Xác nhận lên lịch'}
                      </button>
                    </form>
                  )}

                  {showOfferForm && (
                    <form className="panel stack-sm" onSubmit={onCreateOffer}>
                      <h3>Tạo đề nghị nhận việc (Offer)</h3>
                      <div className="form-grid">
                        <label className="field">
                          Mức lương đề nghị (VND)
                          <input
                            type="number"
                            min={1}
                            value={offerForm.salary_amount}
                            onChange={(e) => setOfferForm({ ...offerForm, salary_amount: e.target.value })}
                            required
                          />
                        </label>
                        <label className="field">
                          Ngày bắt đầu
                          <input
                            type="date"
                            value={offerForm.start_date}
                            onChange={(e) => setOfferForm({ ...offerForm, start_date: e.target.value })}
                            required
                          />
                        </label>
                        <label className="field full">
                          Hạn phản hồi
                          <input
                            type="datetime-local"
                            value={offerForm.expires_at}
                            onChange={(e) => setOfferForm({ ...offerForm, expires_at: e.target.value })}
                            required
                          />
                        </label>
                        <label className="field full">
                          Phúc lợi
                          <textarea
                            value={offerForm.benefits}
                            onChange={(e) => setOfferForm({ ...offerForm, benefits: e.target.value })}
                          />
                        </label>
                      </div>
                      <label className="checkbox-chip" style={{ alignSelf: 'flex-start' }}>
                        <input
                          type="checkbox"
                          checked={offerForm.send_now}
                          onChange={(e) => setOfferForm({ ...offerForm, send_now: e.target.checked })}
                        />
                        Gửi ngay cho ứng viên sau khi tạo
                      </label>
                      <button type="submit" className="success" disabled={actionBusy}>
                        {actionBusy ? 'Đang xử lý...' : offerForm.send_now ? 'Tạo & Gửi Offer' : 'Lưu Offer nháp'}
                      </button>
                    </form>
                  )}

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
                          {h.note && <p style={{ marginTop: 4 }}>{h.note}</p>}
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
