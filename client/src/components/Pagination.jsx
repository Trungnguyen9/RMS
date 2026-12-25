export default function Pagination({ page, limit, total, onPageChange }) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return (
    <div className="pager">
      <span>
        Trang <strong>{page}</strong> / {totalPages} · Tổng <strong>{total}</strong> kết quả
      </span>
      <div className="pager-actions">
        <button type="button" className="secondary sm" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
          Trang trước
        </button>
        <button
          type="button"
          className="secondary sm"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Trang sau
        </button>
      </div>
    </div>
  );
}
