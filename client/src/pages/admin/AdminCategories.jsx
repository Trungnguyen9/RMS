import { useEffect, useState } from 'react';
import { catalogApi } from '../../api/catalog.js';
import { errorMessage } from '../../api/http.js';
import Pagination from '../../components/Pagination.jsx';
import { AlertBanner, EmptyState, LoadingSkeleton } from '../../components/StateBlock.jsx';

const LIMIT = 10;

export default function AdminCategories() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ name: '', description: '' });
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const params = { page, limit: LIMIT };
    if (search.trim()) params.search = search.trim();
    catalogApi
      .listCategories(params)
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
  }, [page, search, reloadKey]);

  const reset = () => {
    setEditingId(null);
    setForm({ name: '', description: '' });
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback({ type: '', message: '' });
    try {
      if (editingId) {
        await catalogApi.updateCategory(editingId, form);
        setFeedback({ type: 'success', message: 'Đã cập nhật danh mục.' });
      } else {
        await catalogApi.createCategory(form);
        setFeedback({ type: 'success', message: 'Đã thêm danh mục mới.' });
      }
      reset();
      setReloadKey((k) => k + 1);
    } catch (err) {
      setFeedback({ type: 'error', message: errorMessage(err) });
    } finally {
      setSubmitting(false);
    }
  };

  const onDelete = async (cat) => {
    if (!window.confirm(`Xóa danh mục "${cat.name}"? (Danh mục đang có tin tuyển dụng sẽ không thể xóa)`)) return;
    setFeedback({ type: '', message: '' });
    try {
      await catalogApi.deleteCategory(cat.id);
      setFeedback({ type: 'success', message: 'Đã xóa danh mục.' });
      setReloadKey((k) => k + 1);
    } catch (err) {
      setFeedback({ type: 'error', message: errorMessage(err) });
    }
  };

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Danh mục việc làm (Platform Admin)</h1>
          <p className="page-subtitle">Quản lý danh mục nghề nghiệp dùng chung trên toàn nền tảng.</p>
        </div>
      </div>

      <AlertBanner type={feedback.type || 'info'} message={feedback.message} />

      <form className="panel toolbar" onSubmit={onSubmit}>
        <input
          placeholder="Tên danh mục..."
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          required
          minLength={2}
        />
        <input
          className="grow"
          placeholder="Mô tả ngắn..."
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
        />
        <button type="submit" disabled={submitting}>
          {submitting ? 'Đang lưu...' : editingId ? 'Cập nhật' : 'Thêm danh mục'}
        </button>
        {editingId && (
          <button type="button" className="secondary" onClick={reset}>
            Hủy
          </button>
        )}
      </form>

      <div className="panel">
        <div className="toolbar">
          <input
            className="grow"
            placeholder="Tìm danh mục..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>

        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : items.length === 0 ? (
          <EmptyState title="Chưa có danh mục nào" />
        ) : (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Tên danh mục</th>
                    <th>Slug</th>
                    <th>Mô tả</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {items.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <strong>{c.name}</strong>
                      </td>
                      <td className="muted">{c.slug}</td>
                      <td>{c.description || '—'}</td>
                      <td className="actions">
                        <button
                          type="button"
                          className="secondary sm"
                          onClick={() => {
                            setEditingId(c.id);
                            setForm({ name: c.name, description: c.description ?? '' });
                          }}
                        >
                          Sửa
                        </button>
                        <button type="button" className="danger sm" onClick={() => onDelete(c)}>
                          Xóa
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={page} limit={LIMIT} total={total} onPageChange={setPage} />
          </>
        )}
      </div>
    </div>
  );
}
