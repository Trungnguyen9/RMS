import { useEffect, useState } from 'react';
import { jobsApi } from '../../api/jobs.js';
import { catalogApi } from '../../api/catalog.js';
import { errorMessage } from '../../api/http.js';
import { useAuth } from '../../context/AuthContext.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import Pagination from '../../components/Pagination.jsx';
import { AlertBanner, EmptyState, LoadingSkeleton } from '../../components/StateBlock.jsx';
import { formatSalaryRange } from '../../utils/format.js';

const LIMIT = 8;
const EMPTY_FORM = {
  category_id: '',
  title: '',
  description: '',
  requirements: '',
  location: '',
  employment_type: 'full_time',
  work_mode: 'hybrid',
  salary_min: '',
  salary_max: '',
  currency: 'VND',
  status: 'open',
  skill_ids: [],
};

export default function CompanyJobs() {
  const { activeCompanyId, activeMembership } = useAuth();
  const [filters, setFilters] = useState({ page: 1, search: '', status: '', sortBy: 'created_at', sortOrder: 'desc' });
  const [reloadKey, setReloadKey] = useState(0);
  const [jobs, setJobs] = useState([]);
  const [total, setTotal] = useState(0);
  const [categories, setCategories] = useState([]);
  const [skills, setSkills] = useState([]);
  const [loading, setLoading] = useState(true);

  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  useEffect(() => {
    Promise.all([catalogApi.listCategories({ page: 1, limit: 100 }), catalogApi.listSkills({})])
      .then(([catRes, skillRes]) => {
        setCategories(catRes.data);
        setSkills(skillRes.data);
        if (catRes.data[0]) {
          setForm((prev) => (prev.category_id ? prev : { ...prev, category_id: String(catRes.data[0].id) }));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!activeCompanyId) return;
    let cancelled = false;
    setLoading(true);
    const params = {
      page: filters.page,
      limit: LIMIT,
      sortBy: filters.sortBy,
      sortOrder: filters.sortOrder,
    };
    if (filters.search.trim()) params.search = filters.search.trim();
    if (filters.status) params.status = filters.status;

    jobsApi
      .listByCompany(activeCompanyId, params)
      .then((res) => {
        if (cancelled) return;
        setJobs(res.data);
        setTotal(res.total);
      })
      .catch((err) => !cancelled && setFeedback({ type: 'error', message: errorMessage(err) }))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [activeCompanyId, filters, reloadKey]);

  const toggleSkill = (id) => {
    setForm((prev) => {
      const exists = prev.skill_ids.includes(id);
      return { ...prev, skill_ids: exists ? prev.skill_ids.filter((s) => s !== id) : [...prev.skill_ids, id] };
    });
  };

  const resetForm = () => {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, category_id: categories[0] ? String(categories[0].id) : '' });
  };

  const startEdit = (job) => {
    setEditingId(job.id);
    setForm({
      category_id: String(job.category_id),
      title: job.title,
      description: job.description,
      requirements: job.requirements ?? '',
      location: job.location ?? '',
      employment_type: job.employment_type,
      work_mode: job.work_mode,
      salary_min: job.salary_min ?? '',
      salary_max: job.salary_max ?? '',
      currency: job.currency ?? 'VND',
      status: job.status,
      skill_ids: (job.skills ?? []).map((s) => s.id),
    });
    setFeedback({ type: '', message: '' });
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback({ type: '', message: '' });
    const payload = {
      category_id: Number(form.category_id),
      title: form.title,
      description: form.description,
      requirements: form.requirements || null,
      location: form.location || null,
      employment_type: form.employment_type,
      work_mode: form.work_mode,
      salary_min: form.salary_min === '' ? null : Number(form.salary_min),
      salary_max: form.salary_max === '' ? null : Number(form.salary_max),
      currency: form.currency || 'VND',
      status: form.status,
      skill_ids: form.skill_ids,
    };
    try {
      if (editingId) {
        await jobsApi.update(activeCompanyId, editingId, payload);
        setFeedback({ type: 'success', message: 'Đã cập nhật tin tuyển dụng.' });
      } else {
        await jobsApi.create(activeCompanyId, payload);
        setFeedback({ type: 'success', message: 'Đã tạo tin tuyển dụng mới.' });
      }
      resetForm();
      setReloadKey((k) => k + 1);
    } catch (err) {
      setFeedback({ type: 'error', message: errorMessage(err) });
    } finally {
      setSubmitting(false);
    }
  };

  const onDelete = async (job) => {
    if (!window.confirm(`Xóa hoặc đóng tin "${job.title}"? (Tin đã có ứng viên sẽ chuyển sang Đã đóng)`)) return;
    setFeedback({ type: '', message: '' });
    try {
      const res = await jobsApi.remove(activeCompanyId, job.id);
      setFeedback({
        type: 'success',
        message: res?.message || 'Đã xóa tin tuyển dụng.',
      });
      if (editingId === job.id) resetForm();
      setReloadKey((k) => k + 1);
    } catch (err) {
      setFeedback({ type: 'error', message: errorMessage(err) });
    }
  };

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Quản lý tin tuyển dụng — {activeMembership?.company_name}</h1>
          <p className="page-subtitle">Tạo, chỉnh sửa, đóng/mở tin và gắn kỹ năng (N–N).</p>
        </div>
      </div>

      <AlertBanner type={feedback.type || 'info'} message={feedback.message} />

      <form className="panel stack" onSubmit={onSubmit}>
        <div className="row-inline" style={{ justifyContent: 'space-between' }}>
          <h2>{editingId ? `Chỉnh sửa tin #${editingId}` : 'Đăng tin tuyển dụng mới'}</h2>
          {editingId && (
            <button type="button" className="secondary sm" onClick={resetForm}>
              Hủy chỉnh sửa
            </button>
          )}
        </div>
        <div className="form-grid">
          <label className="field">
            Tiêu đề vị trí
            <input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              required
              minLength={3}
              maxLength={200}
            />
          </label>
          <label className="field">
            Danh mục
            <select
              value={form.category_id}
              onChange={(e) => setForm({ ...form, category_id: e.target.value })}
              required
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Địa điểm
            <input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
          </label>
          <label className="field">
            Trạng thái
            <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              <option value="draft">Nháp (draft)</option>
              <option value="open">Đang tuyển (open)</option>
              <option value="closed">Đã đóng (closed)</option>
            </select>
          </label>
          <label className="field">
            Loại hình
            <select
              value={form.employment_type}
              onChange={(e) => setForm({ ...form, employment_type: e.target.value })}
            >
              <option value="full_time">Full-time</option>
              <option value="part_time">Part-time</option>
              <option value="contract">Contract</option>
              <option value="internship">Internship</option>
            </select>
          </label>
          <label className="field">
            Chế độ làm việc
            <select value={form.work_mode} onChange={(e) => setForm({ ...form, work_mode: e.target.value })}>
              <option value="onsite">Onsite</option>
              <option value="hybrid">Hybrid</option>
              <option value="remote">Remote</option>
            </select>
          </label>
          <label className="field">
            Lương tối thiểu (VND)
            <input
              type="number"
              min={0}
              value={form.salary_min}
              onChange={(e) => setForm({ ...form, salary_min: e.target.value })}
            />
          </label>
          <label className="field">
            Lương tối đa (VND)
            <input
              type="number"
              min={0}
              value={form.salary_max}
              onChange={(e) => setForm({ ...form, salary_max: e.target.value })}
            />
          </label>
          <label className="field full">
            Mô tả công việc
            <textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              required
              minLength={10}
            />
          </label>
          <label className="field full">
            Yêu cầu ứng viên
            <textarea
              value={form.requirements}
              onChange={(e) => setForm({ ...form, requirements: e.target.value })}
            />
          </label>
          <div className="field full">
            <span>Kỹ năng yêu cầu</span>
            <div className="chip-list" style={{ marginTop: 4 }}>
              {skills.map((s) => (
                <label key={s.id} className="checkbox-chip">
                  <input
                    type="checkbox"
                    checked={form.skill_ids.includes(s.id)}
                    onChange={() => toggleSkill(s.id)}
                  />
                  {s.name}
                </label>
              ))}
            </div>
          </div>
        </div>
        <div>
          <button type="submit" disabled={submitting}>
            {submitting ? 'Đang lưu...' : editingId ? 'Lưu cập nhật' : 'Tạo tin tuyển dụng'}
          </button>
        </div>
      </form>

      <div className="panel">
        <div className="toolbar">
          <input
            className="grow"
            placeholder="Tìm tin theo tiêu đề hoặc địa điểm..."
            value={filters.search}
            onChange={(e) => setFilters((p) => ({ ...p, search: e.target.value, page: 1 }))}
          />
          <select
            value={filters.status}
            onChange={(e) => setFilters((p) => ({ ...p, status: e.target.value, page: 1 }))}
          >
            <option value="">Tất cả trạng thái</option>
            <option value="draft">Nháp</option>
            <option value="open">Đang tuyển</option>
            <option value="closed">Đã đóng</option>
          </select>
        </div>

        {loading ? (
          <LoadingSkeleton rows={5} />
        ) : jobs.length === 0 ? (
          <EmptyState title="Chưa có tin tuyển dụng nào" description="Hãy tạo tin tuyển dụng đầu tiên bằng biểu mẫu phía trên." />
        ) : (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Tiêu đề & Kỹ năng</th>
                    <th>Lương</th>
                    <th>Ứng viên</th>
                    <th>Trạng thái</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {jobs.map((job) => (
                    <tr key={job.id}>
                      <td>
                        <strong>{job.title}</strong>
                        <div className="muted" style={{ fontSize: '0.8rem' }}>
                          {job.category_name} · {job.work_mode} · {job.location || 'Toàn quốc'}
                        </div>
                        {job.skills?.length > 0 && (
                          <div className="chip-list" style={{ marginTop: 4 }}>
                            {job.skills.map((s) => (
                              <span key={s.id} className="chip">
                                {s.name}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td>{formatSalaryRange(job.salary_min, job.salary_max, job.currency)}</td>
                      <td>{job.applications_count ?? 0}</td>
                      <td>
                        <StatusBadge status={job.status} />
                      </td>
                      <td className="actions">
                        <button type="button" className="secondary sm" onClick={() => startEdit(job)}>
                          Sửa
                        </button>
                        <button type="button" className="danger sm" onClick={() => onDelete(job)}>
                          Xóa / Đóng
                        </button>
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
              onPageChange={(page) => setFilters((p) => ({ ...p, page }))}
            />
          </>
        )}
      </div>
    </div>
  );
}
