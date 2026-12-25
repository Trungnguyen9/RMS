const STATUS_MAP = {
  // Application statuses
  pending: { label: 'Chờ duyệt', tone: 'neutral' },
  reviewing: { label: 'Đang xem xét', tone: 'info' },
  shortlisted: { label: 'Vào danh sách ngắn', tone: 'purple' },
  interviewing: { label: 'Đang phỏng vấn', tone: 'warn' },
  offered: { label: 'Đã gửi offer', tone: 'info' },
  hired: { label: 'Đã tuyển', tone: 'success' },
  rejected: { label: 'Từ chối', tone: 'danger' },
  withdrawn: { label: 'Đã rút', tone: 'neutral' },

  // Job / Company / Membership statuses
  draft: { label: 'Nháp', tone: 'neutral' },
  open: { label: 'Đang tuyển', tone: 'success' },
  closed: { label: 'Đã đóng', tone: 'danger' },
  active: { label: 'Hoạt động', tone: 'success' },
  inactive: { label: 'Ngừng hoạt động', tone: 'danger' },
  suspended: { label: 'Bị khóa', tone: 'danger' },

  // Interview statuses
  scheduled: { label: 'Đã lên lịch', tone: 'info' },
  completed: { label: 'Hoàn thành', tone: 'success' },
  cancelled: { label: 'Đã hủy', tone: 'danger' },

  // Offer statuses
  sent: { label: 'Đã gửi', tone: 'info' },
  accepted: { label: 'Đã chấp nhận', tone: 'success' },
  declined: { label: 'Đã từ chối', tone: 'danger' },
  expired: { label: 'Hết hạn', tone: 'warn' },
  superseded: { label: 'Đã thay thế', tone: 'neutral' },

  // Email statuses
  failed: { label: 'Gửi lỗi', tone: 'danger' },

  // Recommendations
  strong_hire: { label: 'Strong Hire', tone: 'success' },
  hire: { label: 'Hire', tone: 'info' },
  neutral: { label: 'Neutral', tone: 'warn' },
  no_hire: { label: 'No Hire', tone: 'danger' },
};

export default function StatusBadge({ status }) {
  const cfg = STATUS_MAP[status] ?? { label: status || '—', tone: 'neutral' };
  return <span className={`badge ${cfg.tone}`}>{cfg.label}</span>;
}
