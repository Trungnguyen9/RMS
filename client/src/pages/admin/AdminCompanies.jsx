import { useEffect, useState } from 'react';
import { companiesApi } from '../../api/companies.js';
import { errorMessage } from '../../api/http.js';
import StatusBadge from '../../components/StatusBadge.jsx';
import Pagination from '../../components/Pagination.jsx';
import { AlertBanner, EmptyState, LoadingSkeleton } from '../../components/StateBlock.jsx';

const LIMIT = 10;
const EMPTY = { name: '', industry: '', location: '', website: '', description: '', status: 'active' };

export default function AdminCompanies() {
  const [filters, setFilters] = useState({ page: 1, search: '', status: '', sortBy: 'created_at', sortOrder: 'desc' });
  const [reloadKey, setReloadKey] = useState(0);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const params = { page: filters.page, limit: LIMIT, sortBy: filters.sortBy, sortOrder: filters.sortOrder };
    if (filters.search.trim()) params.search = filters.search.trim();
    if (filters.status) params.status = filters.status;

    companiesApi
      .list(params)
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
  }, [filters, reloadKey]);

  const reset = () => {
    setEditingId(null);
    setForm(EMPTY);
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback({ type: '', message: '' });
    try {
      if (editingId) {
        await companiesApi.update(editingId, form);
        setFeedback({ type: 'success', message: 'Đã cập nhật công ty.' });
      } else {
        await companiesApi.create(form);
        setFeedback({ type: 'success', message: 'Đã tạo công ty mới.' });
      }
      reset();
      setReloadKey((k) => k + 1);
    } catch (err) {
      setFeedback({ type: 'error', message: errorMessage(err) });
    } finally {
      setSubmitting(false);
    }
  };

  const onDeactivate = async (c) => {
    if (!window.confirm(`Ngừng hoạt động công ty "${c.name}"?`)) return;
    try {
      await companiesApi.deactivate(c.id);
      setFeedback({ type: 'success', message: `Đã chuyển "${c.name}" sang trạng thái ngừng hoạt động.` });
      setReloadKey((k) => k + 1);
    } catch (err) {
      setFeedback({ type: 'error', message: errorMessage(err) });
    }
  };

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Quản lý Công ty (Platform Admin)</h1>
          <p className="page-subtitle">Tạo, chỉnh sửa và quản lý trạng thái các công ty trên nền tảng.</p>
        </div>
      </div>

      <AlertBanner type={feedback.type || 'info'} message={feedback.message} />

      <form className="panel stack" onSubmit={onSubmit}>
        <div className="row-inline" style={{ justifyContent: 'space-between' }}>
          <h2>{editingId ? `Cập nhật công ty #${editingId}` : 'Thêm công ty mới'}</h2>
          {editingId && (
            <button type="button" className="secondary sm" onClick={reset}>
              Hủy
            </button>
          )}
        </div>
        <div className="form-grid">
          <label className="field">
            Tên công ty
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required minLength={2} />
          </label>
          <label className="field">
            Lĩnh vực
            <input value={form.industry} onChange={(e) => setForm({ ...form, industry: e.target.value })} />
          </label>
          <label className="field">
            Địa điểm
            <input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
          </label>
          <label className="field">
            Trạng thái
            <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              <option value="active">Hoạt động</option>
              <option value="inactive">Ngừng hoạt động</option>
            </select>
          </label>
          <label className="field full">
            Website
            <input type="url" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
          </label>
          <label className="field full">
            Mô tả
            <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </label>
        </div>
        <div>
          <button type="submit" disabled={submitting}>
            {submitting ? 'Đang lưu...' : editingId ? 'Lưu thay đổi' : 'Tạo công ty'}
          </button>
        </div>
      </form>

      <div className="panel">
        <div className="toolbar">
          <input
            className="grow"
            placeholder="Tìm công ty..."
            value={filters.search}
            onChange={(e) => setFilters((p) => ({ ...p, search: e.target.value, page: 1 }))}
          />
          <select
            value={filters.status}
            onChange={(e) => setFilters((p) => ({ ...p, status: e.target.value, page: 1 }))}
          >
            <option value="">Tất cả trạng thái</option>
            <option value="active">Hoạt động</option>
            <option value="inactive">Ngừng hoạt động</option>
          </select>
        </div>

        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : items.length === 0 ? (
          <EmptyState title="Không tìm thấy công ty nào" />
        ) : (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Tên công ty & Slug</th>
                    <th>Lĩnh vực / Địa điểm</th>
                    <th>Trạng thái</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {items.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <strong>{c.name}</strong>
                        <div className="muted" style={{ fontSize: '0.8rem' }}>
                          {c.slug}
                        </div>
                      </td>
                      <td>
                        {c.industry || '—'} · {c.location || '—'}
                      </td>
                      <td>
                        <StatusBadge status={c.status} />
                      </td>
                      <td className="actions">
                        <button
                          type="button"
                          className="secondary sm"
                          onClick={() => {
                            setEditingId(c.id);
                            setForm({
                              name: c.name,
                              industry: c.industry ?? '',
                              location: c.location ?? '',
                              website: c.website ?? '',
                              description: c.description ?? '',
                              status: c.status,
                            });
                          }}
                        >
                          Sửa
                        </button>
                        {c.status === 'active' && (
                          <button type="button" className="danger sm" onClick={() => onDeactivate(c)}>
                            Ngừng
                          </button>
                        )}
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
