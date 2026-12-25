import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { jobsApi } from '../../api/jobs.js';
import { catalogApi } from '../../api/catalog.js';
import { applicationsApi } from '../../api/applications.js';
import { errorMessage } from '../../api/http.js';
import { useAuth } from '../../context/AuthContext.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import Pagination from '../../components/Pagination.jsx';
import { AlertBanner, EmptyState, LoadingSkeleton } from '../../components/StateBlock.jsx';
import { formatDate, formatSalaryRange } from '../../utils/format.js';

const LIMIT = 8;

export default function JobsPublic() {
  const { user, hasGlobalRole } = useAuth();
  const [filters, setFilters] = useState({
    page: 1,
    search: '',
    category_id: '',
    work_mode: '',
    sortBy: 'published_at',
    sortOrder: 'desc',
  });
  const [categories, setCategories] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedJob, setSelectedJob] = useState(null);
  const [coverLetter, setCoverLetter] = useState('');
  const [applying, setApplying] = useState(false);
  const [applyFeedback, setApplyFeedback] = useState({ type: '', message: '' });

  useEffect(() => {
    catalogApi
      .listCategories({ page: 1, limit: 100 })
      .then((res) => setCategories(res.data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    const params = {
      page: filters.page,
      limit: LIMIT,
      sortBy: filters.sortBy,
      sortOrder: filters.sortOrder,
    };
    if (filters.search.trim()) params.search = filters.search.trim();
    if (filters.category_id) params.category_id = filters.category_id;
    if (filters.work_mode) params.work_mode = filters.work_mode;

    jobsApi
      .listPublic(params)
      .then((res) => {
        if (cancelled) return;
        setJobs(res.data);
        setTotal(res.total);
        if (res.data.length > 0 && (!selectedJob || !res.data.some((j) => j.id === selectedJob.id))) {
          setSelectedJob(res.data[0]);
        } else if (res.data.length === 0) {
          setSelectedJob(null);
        }
      })
      .catch((err) => !cancelled && setError(errorMessage(err)))
      .finally(() => !cancelled && setLoading(false));

    return () => {
      cancelled = true;
    };
  }, [filters]);

  const updateFilter = (patch) => setFilters((prev) => ({ ...prev, ...patch, page: patch.page ?? 1 }));

  const onApply = async (e) => {
    e.preventDefault();
    if (!selectedJob) return;
    setApplying(true);
    setApplyFeedback({ type: '', message: '' });
    try {
      await applicationsApi.apply(selectedJob.id, { cover_letter: coverLetter || null });
      setCoverLetter('');
      setApplyFeedback({
        type: 'success',
        message: 'Nộp hồ sơ thành công! Bạn có thể theo dõi tiến độ tại mục Đơn ứng tuyển.',
      });
    } catch (err) {
      setApplyFeedback({ type: 'error', message: errorMessage(err) });
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Việc làm đang tuyển</h1>
          <p className="page-subtitle">
            Tìm kiếm vị trí phù hợp từ các công ty trên nền tảng. Xem công khai không cần đăng nhập.
          </p>
        </div>
      </div>

      <div className="panel">
        <div className="toolbar">
          <input
            className="grow"
            placeholder="Tìm theo chức danh, mô tả hoặc công ty..."
            value={filters.search}
            onChange={(e) => updateFilter({ search: e.target.value })}
          />
          <select value={filters.category_id} onChange={(e) => updateFilter({ category_id: e.target.value })}>
            <option value="">Tất cả danh mục</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select value={filters.work_mode} onChange={(e) => updateFilter({ work_mode: e.target.value })}>
            <option value="">Mọi hình thức</option>
            <option value="onsite">Onsite</option>
            <option value="hybrid">Hybrid</option>
            <option value="remote">Remote</option>
          </select>
          <select
            value={`${filters.sortBy}:${filters.sortOrder}`}
            onChange={(e) => {
              const [sortBy, sortOrder] = e.target.value.split(':');
              updateFilter({ sortBy, sortOrder });
            }}
          >
            <option value="published_at:desc">Mới đăng nhất</option>
            <option value="salary_max:desc">Lương cao nhất</option>
            <option value="title:asc">Tên A–Z</option>
          </select>
        </div>

        <AlertBanner type="error" message={error} />

        {loading ? (
          <LoadingSkeleton rows={6} />
        ) : jobs.length === 0 ? (
          <EmptyState
            title="Không tìm thấy tin tuyển dụng phù hợp"
            description="Thử xóa bộ lọc hoặc thay đổi từ khóa tìm kiếm."
          />
        ) : (
          <div className="split-layout">
            <div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Vị trí & Công ty</th>
                      <th>Mức lương</th>
                      <th>Hình thức</th>
                    </tr>
                  </thead>
                  <tbody>
                    {jobs.map((job) => (
                      <tr
                        key={job.id}
                        className={`clickable${selectedJob?.id === job.id ? ' selected' : ''}`}
                        onClick={() => {
                          setSelectedJob(job);
                          setApplyFeedback({ type: '', message: '' });
                        }}
                      >
                        <td>
                          <strong>{job.title}</strong>
                          <div className="muted" style={{ fontSize: '0.82rem' }}>
                            {job.company_name} · {job.location || 'Toàn quốc'}
                          </div>
                          {job.skills?.length > 0 && (
                            <div className="chip-list" style={{ marginTop: 6 }}>
                              {job.skills.map((s) => (
                                <span key={s.id} className="chip">
                                  {s.name}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          {formatSalaryRange(job.salary_min, job.salary_max, job.currency)}
                        </td>
                        <td>
                          <span className="chip">{job.work_mode}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination
                page={filters.page}
                limit={LIMIT}
                total={total}
                onPageChange={(page) => updateFilter({ page })}
              />
            </div>

            {selectedJob && (
              <div className="panel stack" style={{ background: 'var(--bg-sidebar)' }}>
                <div className="row-inline" style={{ justifyContent: 'space-between' }}>
                  <div>
                    <h2>{selectedJob.title}</h2>
                    <p className="muted" style={{ fontSize: '0.85rem', marginTop: 2 }}>
                      {selectedJob.company_name} · {selectedJob.category_name} · Đăng ngày {formatDate(selectedJob.published_at)}
                    </p>
                  </div>
                  <StatusBadge status={selectedJob.status} />
                </div>

                <div className="chip-list">
                  <span className="chip">{formatSalaryRange(selectedJob.salary_min, selectedJob.salary_max, selectedJob.currency)}</span>
                  <span className="chip">{selectedJob.employment_type}</span>
                  <span className="chip">{selectedJob.work_mode}</span>
                  {selectedJob.location && <span className="chip">{selectedJob.location}</span>}
                </div>

                <div className="stack-sm">
                  <h3>Mô tả công việc</h3>
                  <p style={{ whiteSpace: 'pre-line', fontSize: '0.9rem' }}>{selectedJob.description}</p>
                </div>

                {selectedJob.requirements && (
                  <div className="stack-sm">
                    <h3>Yêu cầu</h3>
                    <p style={{ whiteSpace: 'pre-line', fontSize: '0.9rem' }}>{selectedJob.requirements}</p>
                  </div>
                )}

                <div className="divider" />

                {!user ? (
                  <div className="stack-sm">
                    <p className="muted" style={{ fontSize: '0.88rem' }}>
                      Đăng nhập bằng tài khoản ứng viên để nộp hồ sơ cho vị trí này.
                    </p>
                    <Link to="/login" className="btn">
                      Đăng nhập để ứng tuyển
                    </Link>
                  </div>
                ) : !hasGlobalRole('candidate') ? (
                  <p className="muted" style={{ fontSize: '0.85rem' }}>
                    Tài khoản hiện tại không có vai trò ứng viên (<code>candidate</code>).
                  </p>
                ) : (
                  <form className="stack-sm" onSubmit={onApply}>
                    <h3>Ứng tuyển vị trí này</h3>
                    <AlertBanner type={applyFeedback.type || 'info'} message={applyFeedback.message} />
                    <label className="field">
                      Thư giới thiệu (không bắt buộc)
                      <textarea
                        value={coverLetter}
                        onChange={(e) => setCoverLetter(e.target.value)}
                        placeholder="Giới thiệu ngắn về kinh nghiệm phù hợp với vị trí..."
                        maxLength={5000}
                      />
                    </label>
                    <button type="submit" disabled={applying}>
                      {applying ? 'Đang nộp hồ sơ...' : 'Nộp hồ sơ ứng tuyển'}
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
