import { useEffect, useState } from 'react';
import { companiesApi } from '../../api/companies.js';
import { errorMessage } from '../../api/http.js';
import { useAuth } from '../../context/AuthContext.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import Pagination from '../../components/Pagination.jsx';
import { AlertBanner, EmptyState, LoadingSkeleton } from '../../components/StateBlock.jsx';

const ALL_ROLES = ['company_admin', 'recruiter', 'interviewer'];
const LIMIT = 10;

export default function CompanySettings() {
  const { activeCompanyId } = useAuth();
  const [company, setCompany] = useState(null);
  const [companyForm, setCompanyForm] = useState({ name: '', industry: '', location: '', website: '', description: '' });
  const [members, setMembers] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [loading, setLoading] = useState(true);

  const [addForm, setAddForm] = useState({ email: '', roles: ['recruiter'] });
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  useEffect(() => {
    if (!activeCompanyId) return;
    let cancelled = false;
    setLoading(true);
    Promise.all([
      companiesApi.get(activeCompanyId),
      companiesApi.listMemberships(activeCompanyId, { page, limit: LIMIT }),
    ])
      .then(([comp, memRes]) => {
        if (cancelled) return;
        setCompany(comp);
        setCompanyForm({
          name: comp.name ?? '',
          industry: comp.industry ?? '',
          location: comp.location ?? '',
          website: comp.website ?? '',
          description: comp.description ?? '',
        });
        setMembers(memRes.data);
        setTotal(memRes.total);
      })
      .catch((err) => !cancelled && setFeedback({ type: 'error', message: errorMessage(err) }))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [activeCompanyId, page, reloadKey]);

  const onSaveCompany = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback({ type: '', message: '' });
    try {
      const updated = await companiesApi.update(activeCompanyId, companyForm);
      setCompany(updated);
      setFeedback({ type: 'success', message: 'Đã cập nhật thông tin công ty.' });
    } catch (err) {
      setFeedback({ type: 'error', message: errorMessage(err) });
    } finally {
      setSubmitting(false);
    }
  };

  const toggleAddRole = (role) => {
    setAddForm((p) => ({
      ...p,
      roles: p.roles.includes(role) ? p.roles.filter((r) => r !== role) : [...p.roles, role],
    }));
  };

  const onAddMember = async (e) => {
    e.preventDefault();
    if (addForm.roles.length === 0) {
      return setFeedback({ type: 'error', message: 'Chọn ít nhất một vai trò công ty.' });
    }
    setSubmitting(true);
    setFeedback({ type: '', message: '' });
    try {
      await companiesApi.addMembership(activeCompanyId, addForm);
      setAddForm({ email: '', roles: ['recruiter'] });
      setFeedback({ type: 'success', message: 'Đã thêm thành viên vào công ty.' });
      setReloadKey((k) => k + 1);
    } catch (err) {
      setFeedback({ type: 'error', message: errorMessage(err) });
    } finally {
      setSubmitting(false);
    }
  };

  const onToggleStatus = async (m) => {
    const nextStatus = m.status === 'active' ? 'inactive' : 'active';
    if (
      nextStatus === 'inactive' &&
      !window.confirm(`Ngừng kích hoạt thành viên "${m.user_name}"? Dữ liệu lịch sử vẫn được giữ nguyên.`)
    ) {
      return;
    }
    setFeedback({ type: '', message: '' });
    try {
      await companiesApi.updateMembership(activeCompanyId, m.id, { status: nextStatus });
      setFeedback({ type: 'success', message: 'Đã cập nhật trạng thái thành viên.' });
      setReloadKey((k) => k + 1);
    } catch (err) {
      setFeedback({ type: 'error', message: errorMessage(err) });
    }
  };

  if (loading) {
    return (
      <div className="panel">
        <LoadingSkeleton rows={6} />
      </div>
    );
  }

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Công ty & Thành viên — {company?.name}</h1>
          <p className="page-subtitle">Cập nhật thông tin công ty và phân quyền nhân sự nội bộ.</p>
        </div>
        {company && <StatusBadge status={company.status} />}
      </div>

      <AlertBanner type={feedback.type || 'info'} message={feedback.message} />

      <form className="panel stack" onSubmit={onSaveCompany}>
        <h2>Thông tin công ty</h2>
        <div className="form-grid">
          <label className="field">
            Tên công ty
            <input
              value={companyForm.name}
              onChange={(e) => setCompanyForm({ ...companyForm, name: e.target.value })}
              required
            />
          </label>
          <label className="field">
            Lĩnh vực
            <input
              value={companyForm.industry}
              onChange={(e) => setCompanyForm({ ...companyForm, industry: e.target.value })}
            />
          </label>
          <label className="field">
            Địa điểm
            <input
              value={companyForm.location}
              onChange={(e) => setCompanyForm({ ...companyForm, location: e.target.value })}
            />
          </label>
          <label className="field">
            Website
            <input
              type="url"
              value={companyForm.website}
              onChange={(e) => setCompanyForm({ ...companyForm, website: e.target.value })}
            />
          </label>
          <label className="field full">
            Mô tả
            <textarea
              value={companyForm.description}
              onChange={(e) => setCompanyForm({ ...companyForm, description: e.target.value })}
            />
          </label>
        </div>
        <div>
          <button type="submit" disabled={submitting}>
            {submitting ? 'Đang lưu...' : 'Lưu thông tin công ty'}
          </button>
        </div>
      </form>

      <div className="panel stack">
        <h2>Thành viên công ty</h2>
        <form className="toolbar" onSubmit={onAddMember}>
          <input
            className="grow"
            type="email"
            placeholder="Email tài khoản đã đăng ký..."
            value={addForm.email}
            onChange={(e) => setAddForm({ ...addForm, email: e.target.value })}
            required
          />
          <div className="chip-list">
            {ALL_ROLES.map((r) => (
              <label key={r} className="checkbox-chip">
                <input type="checkbox" checked={addForm.roles.includes(r)} onChange={() => toggleAddRole(r)} />
                {r}
              </label>
            ))}
          </div>
          <button type="submit" disabled={submitting}>
            Thêm thành viên
          </button>
        </form>

        {members.length === 0 ? (
          <EmptyState title="Chưa có thành viên nào" />
        ) : (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Thành viên</th>
                    <th>Vai trò công ty</th>
                    <th>Trạng thái</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {members.map((m) => (
                    <tr key={m.id}>
                      <td>
                        <strong>{m.user_name}</strong>
                        <div className="muted" style={{ fontSize: '0.8rem' }}>
                          {m.user_email}
                        </div>
                      </td>
                      <td>
                        <div className="chip-list">
                          {m.roles.map((r) => (
                            <span key={r} className="chip">
                              {r}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td>
                        <StatusBadge status={m.status} />
                      </td>
                      <td className="actions">
                        <button
                          type="button"
                          className={m.status === 'active' ? 'danger sm' : 'secondary sm'}
                          onClick={() => onToggleStatus(m)}
                        >
                          {m.status === 'active' ? 'Ngừng hoạt động' : 'Kích hoạt lại'}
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
