import { useEffect, useState } from 'react';
import { offersApi } from '../../api/offers.js';
import { errorMessage } from '../../api/http.js';
import { useAuth } from '../../context/AuthContext.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import Pagination from '../../components/Pagination.jsx';
import { AlertBanner, EmptyState, LoadingSkeleton } from '../../components/StateBlock.jsx';
import { formatDate, formatDateTime, formatMoney } from '../../utils/format.js';

const LIMIT = 10;

export default function CompanyOffers() {
  const { activeCompanyId, activeMembership } = useAuth();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [offers, setOffers] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  useEffect(() => {
    if (!activeCompanyId) return;
    let cancelled = false;
    setLoading(true);
    const params = { page, limit: LIMIT };
    if (statusFilter) params.status = statusFilter;

    offersApi
      .listByCompany(activeCompanyId, params)
      .then((res) => {
        if (cancelled) return;
        setOffers(res.data);
        setTotal(res.total);
      })
      .catch((err) => !cancelled && setFeedback({ type: 'error', message: errorMessage(err) }))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [activeCompanyId, page, statusFilter, reloadKey]);

  const onSend = async (offer) => {
    setBusyId(offer.id);
    setFeedback({ type: '', message: '' });
    try {
      await offersApi.send(activeCompanyId, offer.id);
      setFeedback({ type: 'success', message: `Đã gửi Offer #${offer.offer_number} cho ${offer.candidate_name}.` });
      setReloadKey((k) => k + 1);
    } catch (err) {
      setFeedback({ type: 'error', message: errorMessage(err) });
    } finally {
      setBusyId(null);
    }
  };

  const onWithdraw = async (offer) => {
    if (!window.confirm(`Rút lại Offer #${offer.offer_number} của ${offer.candidate_name}?`)) return;
    setBusyId(offer.id);
    setFeedback({ type: '', message: '' });
    try {
      await offersApi.withdraw(activeCompanyId, offer.id);
      setFeedback({ type: 'success', message: 'Đã rút lại offer.' });
      setReloadKey((k) => k + 1);
    } catch (err) {
      setFeedback({ type: 'error', message: errorMessage(err) });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Quản lý Offer — {activeMembership?.company_name}</h1>
          <p className="page-subtitle">Theo dõi các phiên bản đề nghị nhận việc và phản hồi của ứng viên.</p>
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
            <option value="draft">Nháp</option>
            <option value="sent">Đã gửi</option>
            <option value="accepted">Đã chấp nhận</option>
            <option value="declined">Đã từ chối</option>
            <option value="withdrawn">Đã rút</option>
            <option value="expired">Hết hạn</option>
            <option value="superseded">Đã thay thế</option>
          </select>
        </div>

        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : offers.length === 0 ? (
          <EmptyState title="Chưa có offer nào" description="Tạo offer mới từ màn hình Hồ sơ ứng viên." />
        ) : (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Ứng viên & Vị trí</th>
                    <th>Phiên bản & Lương</th>
                    <th>Ngày nhận việc / Hạn</th>
                    <th>Trạng thái</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {offers.map((o) => (
                    <tr key={o.id}>
                      <td>
                        <strong>{o.candidate_name}</strong>
                        <div className="muted" style={{ fontSize: '0.8rem' }}>
                          {o.job_title}
                        </div>
                      </td>
                      <td>
                        <strong>Offer #{o.offer_number}</strong> · {formatMoney(o.salary_amount, o.currency)}
                      </td>
                      <td style={{ fontSize: '0.82rem' }}>
                        Bắt đầu: {formatDate(o.start_date)}
                        <div className="muted">Hạn: {formatDateTime(o.expires_at)}</div>
                      </td>
                      <td>
                        <StatusBadge status={o.status} />
                      </td>
                      <td className="actions">
                        {o.status === 'draft' && (
                          <button type="button" className="success sm" disabled={busyId === o.id} onClick={() => onSend(o)}>
                            Gửi
                          </button>
                        )}
                        {['draft', 'sent'].includes(o.status) && (
                          <button type="button" className="danger sm" disabled={busyId === o.id} onClick={() => onWithdraw(o)}>
                            Rút
                          </button>
                        )}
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
