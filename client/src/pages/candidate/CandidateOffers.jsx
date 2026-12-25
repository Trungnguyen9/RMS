import { useEffect, useState } from 'react';
import { offersApi } from '../../api/offers.js';
import { errorMessage } from '../../api/http.js';
import StatusBadge from '../../components/StatusBadge.jsx';
import Pagination from '../../components/Pagination.jsx';
import { AlertBanner, EmptyState, LoadingSkeleton } from '../../components/StateBlock.jsx';
import { formatDate, formatDateTime, formatMoney } from '../../utils/format.js';

const LIMIT = 10;

export default function CandidateOffers() {
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [offers, setOffers] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [respondingId, setRespondingId] = useState(null);
  const [noteById, setNoteById] = useState({});
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    offersApi
      .listMine({ page, limit: LIMIT })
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
  }, [page, reloadKey]);

  const onRespond = async (offer, decision) => {
    const label = decision === 'accepted' ? 'CHẤP NHẬN' : 'TỪ CHỐI';
    if (!window.confirm(`Xác nhận ${label} Offer #${offer.offer_number} cho vị trí "${offer.job_title}"?`)) return;
    setRespondingId(offer.id);
    setFeedback({ type: '', message: '' });
    try {
      await offersApi.respond(offer.id, {
        decision,
        response_note: noteById[offer.id] || null,
      });
      setFeedback({
        type: 'success',
        message:
          decision === 'accepted'
            ? 'Chúc mừng! Bạn đã chấp nhận offer. Trạng thái đơn ứng tuyển đã chuyển sang Đã tuyển (hired).'
            : 'Bạn đã từ chối offer này.',
      });
      setReloadKey((k) => k + 1);
    } catch (err) {
      setFeedback({ type: 'error', message: errorMessage(err) });
    } finally {
      setRespondingId(null);
    }
  };

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Đề nghị nhận việc (Offers)</h1>
          <p className="page-subtitle">Xem chi tiết đề nghị từ các công ty và gửi phản hồi trước hạn.</p>
        </div>
      </div>

      <AlertBanner type={feedback.type || 'info'} message={feedback.message} />

      <div className="panel">
        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : offers.length === 0 ? (
          <EmptyState
            title="Chưa có offer nào"
            description="Khi nhà tuyển dụng gửi đề nghị nhận việc, offer sẽ xuất hiện tại đây."
          />
        ) : (
          <div className="stack">
            {offers.map((offer) => (
              <div
                key={offer.id}
                className="panel stack-sm"
                style={{ background: 'var(--bg-sidebar)', boxShadow: 'none' }}
              >
                <div className="row-inline" style={{ justifyContent: 'space-between' }}>
                  <div>
                    <h3>
                      {offer.job_title} — Offer #{offer.offer_number}
                    </h3>
                    <p className="muted" style={{ fontSize: '0.84rem' }}>
                      {offer.company_name} · Gửi lúc {formatDateTime(offer.sent_at)}
                    </p>
                  </div>
                  <StatusBadge status={offer.status} />
                </div>

                <div className="chip-list">
                  <span className="chip">Mức lương: {formatMoney(offer.salary_amount, offer.currency)}</span>
                  <span className="chip">Ngày bắt đầu: {formatDate(offer.start_date)}</span>
                  <span className="chip">Hạn phản hồi: {formatDateTime(offer.expires_at)}</span>
                </div>

                {offer.benefits && (
                  <p style={{ fontSize: '0.88rem' }}>
                    <strong>Phúc lợi:</strong> {offer.benefits}
                  </p>
                )}
                {offer.notes && (
                  <p style={{ fontSize: '0.88rem' }}>
                    <strong>Ghi chú:</strong> {offer.notes}
                  </p>
                )}

                {offer.status === 'sent' && (
                  <div className="stack-sm" style={{ marginTop: 6 }}>
                    <input
                      placeholder="Ghi chú phản hồi (không bắt buộc)..."
                      value={noteById[offer.id] ?? ''}
                      onChange={(e) => setNoteById({ ...noteById, [offer.id]: e.target.value })}
                    />
                    <div className="row-inline">
                      <button
                        type="button"
                        className="success sm"
                        disabled={respondingId === offer.id}
                        onClick={() => onRespond(offer, 'accepted')}
                      >
                        {respondingId === offer.id ? 'Đang gửi...' : 'Chấp nhận Offer'}
                      </button>
                      <button
                        type="button"
                        className="danger sm"
                        disabled={respondingId === offer.id}
                        onClick={() => onRespond(offer, 'declined')}
                      >
                        Từ chối Offer
                      </button>
                    </div>
                  </div>
                )}

                {offer.response_note && (
                  <p className="muted" style={{ fontSize: '0.82rem' }}>
                    Phản hồi của bạn ({formatDateTime(offer.responded_at)}): {offer.response_note}
                  </p>
                )}
              </div>
            ))}
            <Pagination page={page} limit={LIMIT} total={total} onPageChange={setPage} />
          </div>
        )}
      </div>
    </div>
  );
}
