export function formatMoney(amount, currency = 'VND') {
  if (amount == null) return 'Thỏa thuận';
  const num = Number(amount);
  if (Number.isNaN(num)) return String(amount);
  if (currency === 'VND') {
    return `${new Intl.NumberFormat('vi-VN').format(num)} ₫`;
  }
  return `${new Intl.NumberFormat('en-US').format(num)} ${currency}`;
}

export function formatSalaryRange(min, max, currency = 'VND') {
  if (min == null && max == null) return 'Thỏa thuận';
  if (min != null && max != null) return `${formatMoney(min, currency)} – ${formatMoney(max, currency)}`;
  if (min != null) return `Từ ${formatMoney(min, currency)}`;
  return `Đến ${formatMoney(max, currency)}`;
}

export function formatDateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(d);
}

export function formatDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short' }).format(d);
}

export function formatFileSize(bytes) {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
