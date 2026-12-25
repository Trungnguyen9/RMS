import { useEffect, useState } from 'react';
import { candidatesApi } from '../../api/candidates.js';
import { errorMessage } from '../../api/http.js';
import { AlertBanner, LoadingSkeleton } from '../../components/StateBlock.jsx';
import { formatDateTime, formatFileSize } from '../../utils/format.js';

const EMPTY_PROFILE = {
  phone: '',
  headline: '',
  summary: '',
  years_of_experience: 0,
  location: '',
  linkedin_url: '',
  portfolio_url: '',
};

export default function CandidateProfile() {
  const [form, setForm] = useState(EMPTY_PROFILE);
  const [resume, setResume] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  useEffect(() => {
    let cancelled = false;
    candidatesApi
      .getProfile()
      .then(({ profile, resume: r }) => {
        if (cancelled) return;
        if (profile) {
          setForm({
            phone: profile.phone ?? '',
            headline: profile.headline ?? '',
            summary: profile.summary ?? '',
            years_of_experience: profile.years_of_experience ?? 0,
            location: profile.location ?? '',
            linkedin_url: profile.linkedin_url ?? '',
            portfolio_url: profile.portfolio_url ?? '',
          });
        }
        setResume(r);
      })
      .catch((err) => !cancelled && setFeedback({ type: 'error', message: errorMessage(err) }))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const onSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFeedback({ type: '', message: '' });
    try {
      const res = await candidatesApi.upsertProfile({
        ...form,
        years_of_experience: Number(form.years_of_experience || 0),
      });
      setResume(res.resume);
      setFeedback({ type: 'success', message: 'Đã lưu hồ sơ ứng viên thành công.' });
    } catch (err) {
      setFeedback({ type: 'error', message: errorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const onUploadResume = async (e) => {
    e.preventDefault();
    if (!selectedFile) return;
    setUploading(true);
    setFeedback({ type: '', message: '' });
    try {
      const res = await candidatesApi.uploadResume(selectedFile);
      setResume(res.resume);
      setSelectedFile(null);
      setFeedback({
        type: 'success',
        message: 'Đã cập nhật CV hiện tại. CV của các đơn ứng tuyển cũ vẫn được giữ nguyên bản chụp.',
      });
    } catch (err) {
      setFeedback({ type: 'error', message: errorMessage(err) });
    } finally {
      setUploading(false);
    }
  };

  const onDownload = async () => {
    try {
      await candidatesApi.downloadResume(resume?.original_name || 'my-cv.pdf');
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
          <h1>Hồ sơ ứng viên & CV</h1>
          <p className="page-subtitle">
            Cập nhật thông tin cá nhân và CV hiện tại trước khi ứng tuyển. File CV được lưu private và chỉ tải qua API có xác thực.
          </p>
        </div>
      </div>

      <AlertBanner type={feedback.type || 'info'} message={feedback.message} />

      <div className="split-layout">
        <form className="panel stack" onSubmit={onSaveProfile}>
          <h2>Thông tin hồ sơ</h2>
          <div className="form-grid">
            <label className="field full">
              Tiêu đề nghề nghiệp (Headline)
              <input
                value={form.headline}
                onChange={(e) => setForm({ ...form, headline: e.target.value })}
                placeholder="VD: Backend Node.js Developer"
                maxLength={200}
              />
            </label>
            <label className="field">
              Số điện thoại
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} maxLength={30} />
            </label>
            <label className="field">
              Số năm kinh nghiệm
              <input
                type="number"
                min={0}
                max={60}
                value={form.years_of_experience}
                onChange={(e) => setForm({ ...form, years_of_experience: e.target.value })}
              />
            </label>
            <label className="field">
              Địa điểm
              <input
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                maxLength={150}
              />
            </label>
            <label className="field">
              LinkedIn URL
              <input
                type="url"
                value={form.linkedin_url}
                onChange={(e) => setForm({ ...form, linkedin_url: e.target.value })}
                placeholder="https://linkedin.com/in/..."
              />
            </label>
            <label className="field full">
              Portfolio / GitHub URL
              <input
                type="url"
                value={form.portfolio_url}
                onChange={(e) => setForm({ ...form, portfolio_url: e.target.value })}
                placeholder="https://github.com/..."
              />
            </label>
            <label className="field full">
              Giới thiệu bản thân
              <textarea
                value={form.summary}
                onChange={(e) => setForm({ ...form, summary: e.target.value })}
                maxLength={5000}
              />
            </label>
          </div>
          <div>
            <button type="submit" disabled={saving}>
              {saving ? 'Đang lưu...' : 'Lưu hồ sơ'}
            </button>
          </div>
        </form>

        <div className="panel stack">
          <h2>CV hiện tại</h2>
          {resume ? (
            <div className="stack-sm" style={{ padding: 12, background: 'var(--bg-sidebar)', borderRadius: 8, border: '1px solid var(--border)' }}>
              <strong>{resume.original_name}</strong>
              <span className="muted" style={{ fontSize: '0.82rem' }}>
                Dung lượng: {formatFileSize(resume.file_size)} · Cập nhật: {formatDateTime(resume.updated_at)}
              </span>
              <div>
                <button type="button" className="secondary sm" onClick={onDownload}>
                  Tải CV hiện tại
                </button>
              </div>
            </div>
          ) : (
            <p className="muted" style={{ fontSize: '0.88rem' }}>
              Bạn chưa tải lên CV nào. Cần có CV hiện tại để nộp đơn ứng tuyển.
            </p>
          )}

          <form className="stack-sm" onSubmit={onUploadResume}>
            <label className="field">
              Tải lên / thay thế CV (PDF, DOC, DOCX — tối đa 5MB)
              <input
                type="file"
                accept=".pdf,.doc,.docx"
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
              />
            </label>
            <button type="submit" disabled={!selectedFile || uploading}>
              {uploading ? 'Đang tải lên...' : resume ? 'Thay thế CV hiện tại' : 'Tải lên CV'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
