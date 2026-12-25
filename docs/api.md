# RMS API Documentation

**Base URL:** `http://localhost:4000/api` (qua Vite proxy: `/api`)  
**Authentication:** Bearer JWT (`Authorization: Bearer <token>`)

---

## 1. Quy ước chung & Định dạng lỗi

Mọi danh sách phân trang trả về:
```json
{
  "data": [],
  "page": 1,
  "limit": 10,
  "total": 25
}
```

Mọi lỗi đều đi qua `errorHandler` tập trung và trả về:
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Dữ liệu không hợp lệ",
    "details": [{ "path": "body.email", "message": "Email không hợp lệ" }]
  }
}
```

| HTTP | Ý nghĩa |
|---|---|
| `400` | Lỗi dữ liệu đầu vào (`VALIDATION_ERROR`, `INVALID_FILE_TYPE`, `FILE_TOO_LARGE`, `PROFILE_REQUIRED`, `RESUME_REQUIRED`) |
| `401` | Thiếu token, token sai hoặc hết hạn (`UNAUTHORIZED`, `INVALID_CREDENTIALS`) |
| `403` | Không đủ vai trò, sai công ty (tenant isolation), không phải chủ tài nguyên hoặc tài khoản bị khóa (`FORBIDDEN`, `NOT_ASSIGNED_INTERVIEWER`, `ACCOUNT_SUSPENDED`) |
| `404` | Không tìm thấy tài nguyên (`NOT_FOUND`) |
| `409` | Xung đột nghiệp vụ (`DUPLICATE_APPLICATION`, `JOB_NOT_OPEN`, `INVALID_STATUS_TRANSITION`, `CANNOT_WITHDRAW`, `ACTIVE_OFFER_EXISTS`, `OFFER_EXPIRED`, `CATEGORY_IN_USE`) |
| `500` / `503` | Lỗi máy chủ / DB không khả dụng (không lộ stack trace ở `production`) |

---

## 2. Thứ tự Middleware

Mọi route được gắn middleware theo đúng thứ tự:

```text
requireAuth
  → requireRole(...globalRoles)                 // Kiểm tra global role trong user_roles
  → requireCompanyMembership(...companyRoles)   // Custom middleware: kiểm tra membership active + vai trò công ty
  → validate({ params, query, body })           // Kiểm tra dữ liệu bằng Zod
  → asyncHandler(controller.action)
  → notFound / errorHandler
```

- **Custom Middleware (`requireCompanyMembership`):** Đọc `:companyId`, truy vấn `company_memberships` + `company_membership_roles`, xác thực trạng thái `active` và vai trò yêu cầu, gắn `req.membership` để service và repository kiểm soát tenant isolation.

---

## 3. Danh sách Endpoint theo Module

### 3.1. Health & Auth
| Method | Endpoint | Middleware / Quyền | Mô tả |
|---|---|---|---|
| `GET` | `/api/health` | Public | Kiểm tra server & kết nối MySQL (`{ status: "ok", db: true }`) |
| `POST` | `/api/auth/register` | `validate` (Public) | Đăng ký user mới, mặc định gán global role `candidate` trong transaction. Body: `{ name, email, password }` → `201 { user, token }` |
| `POST` | `/api/auth/login` | `validate` (Public) | Đăng nhập. Body: `{ email, password }` → `200 { user: { ..., roles, memberships }, token }` |
| `GET` | `/api/auth/me` | `requireAuth` | Lấy thông tin user hiện tại kèm `roles` & `memberships` |

### 3.2. Companies & Memberships (CRUD #1)
| Method | Endpoint | Middleware / Quyền | Mô tả |
|---|---|---|---|
| `GET` | `/api/companies` | `requireAuth`, `requireRole('platform_admin')`, `validate` | Danh sách công ty (`page`, `limit`, `search`, `status`, `sortBy`, `sortOrder`) |
| `POST` | `/api/companies` | `requireAuth`, `requireRole('platform_admin')`, `validate` | Tạo công ty mới. Body: `{ name, slug?, description?, website?, industry?, location?, status? }` → `201` |
| `GET` | `/api/companies/:companyId` | `requireAuth`, `validate` | Chi tiết công ty (Platform Admin hoặc thành viên active của công ty) |
| `PATCH` | `/api/companies/:companyId` | `requireAuth`, `validate` | Cập nhật công ty (Platform Admin hoặc Company Admin; chỉ Platform Admin đổi `status`) |
| `DELETE` | `/api/companies/:companyId` | `requireAuth`, `requireRole('platform_admin')`, `validate` | Ngừng hoạt động công ty (`status = 'inactive'` — soft-deactivate bảo toàn lịch sử) |
| `GET` | `/api/companies/:companyId/memberships` | `requireAuth`, `requireCompanyMembership('company_admin', 'recruiter')`, `validate` | Danh sách thành viên công ty (`search`, `status`, `role`, `sortBy`, `sortOrder`, `page`, `limit`) |
| `POST` | `/api/companies/:companyId/memberships` | `requireAuth`, `requireCompanyMembership('company_admin')`, `validate` | Thêm tài khoản đã đăng ký vào công ty. Body: `{ email, roles: ['recruiter', ...] }` → `201` |
| `PATCH` | `/api/companies/:companyId/memberships/:membershipId` | `requireAuth`, `requireCompanyMembership('company_admin')`, `validate` | Cập nhật `status` / `roles` (chặn khóa Company Admin cuối cùng — `409`) |

### 3.3. Job Categories & Skills (CRUD #2)
| Method | Endpoint | Middleware / Quyền | Mô tả |
|---|---|---|---|
| `GET` | `/api/job-categories` | `validate` (Public) | Danh sách danh mục việc làm (`search`, `sortBy`, `sortOrder`, `page`, `limit`) |
| `GET` | `/api/job-categories/:id` | `validate` (Public) | Chi tiết danh mục |
| `POST` | `/api/job-categories` | `requireAuth`, `requireRole('platform_admin')`, `validate` | Tạo danh mục. Body: `{ name, slug?, description? }` → `201` |
| `PATCH` | `/api/job-categories/:id` | `requireAuth`, `requireRole('platform_admin')`, `validate` | Cập nhật danh mục |
| `DELETE` | `/api/job-categories/:id` | `requireAuth`, `requireRole('platform_admin')`, `validate` | Xóa vật lý khi chưa có job dùng (`204`), trả `409 CATEGORY_IN_USE` nếu đang dùng |
| `GET` | `/api/skills` | `validate` (Public) | Danh sách kỹ năng (`search`) |
| `POST` | `/api/skills` | `requireAuth`, `validate` | Tạo kỹ năng mới. Body: `{ name, slug? }` → `201` |

### 3.4. Candidate Profile & Private Resume
| Method | Endpoint | Middleware / Quyền | Mô tả |
|---|---|---|---|
| `GET` | `/api/candidate/profile` | `requireAuth`, `requireRole('candidate')` | Lấy `{ profile, resume }` của ứng viên hiện tại |
| `PUT` | `/api/candidate/profile` | `requireAuth`, `requireRole('candidate')`, `validate` | Tạo/cập nhật hồ sơ (`phone`, `headline`, `summary`, `years_of_experience`, `location`, `linkedin_url`, `portfolio_url`) |
| `GET` | `/api/candidate/resume` | `requireAuth`, `requireRole('candidate')` | Lấy metadata CV hiện tại |
| `POST` | `/api/candidate/resume` | `requireAuth`, `requireRole('candidate')`, `uploadResumeMiddleware` | Upload/thay thế CV hiện tại (`multipart/form-data`, field `resume`, PDF/DOC/DOCX ≤ 5MB) |
| `GET` | `/api/candidate/resume/download` | `requireAuth`, `requireRole('candidate')` | Tải xuống file CV hiện tại (stream private) |

### 3.5. Jobs (Public Browsing & Company CRUD #3)
| Method | Endpoint | Middleware / Quyền | Mô tả |
|---|---|---|---|
| `GET` | `/api/jobs` | `validate` (Public) | Tìm kiếm việc làm đang `open` của công ty `active` (`search`, `category_id`, `skill_id`, `company_id`, `location`, `employment_type`, `work_mode`, `sortBy`, `sortOrder`, `page`, `limit`) |
| `GET` | `/api/jobs/:id` | `validate` (Public) | Chi tiết việc làm đang mở kèm mảng `skills` |
| `GET` | `/api/companies/:companyId/jobs` | `requireAuth`, `requireCompanyMembership('company_admin', 'recruiter')`, `validate` | Danh sách tất cả job của công ty (`draft`, `open`, `closed`) |
| `POST` | `/api/companies/:companyId/jobs` | `requireAuth`, `requireCompanyMembership('company_admin', 'recruiter')`, `validate` | Tạo job + gắn `skill_ids` (N–N) trong transaction → `201` |
| `GET` | `/api/companies/:companyId/jobs/:jobId` | `requireAuth`, `requireCompanyMembership('company_admin', 'recruiter')`, `validate` | Chi tiết job thuộc công ty |
| `PATCH` | `/api/companies/:companyId/jobs/:jobId` | `requireAuth`, `requireCompanyMembership('company_admin', 'recruiter')`, `validate` | Cập nhật thông tin, trạng thái (`draft`/`open`/`closed`) và `skill_ids` |
| `DELETE` | `/api/companies/:companyId/jobs/:jobId` | `requireAuth`, `requireCompanyMembership('company_admin', 'recruiter')`, `validate` | Xóa vật lý (`204`) nếu 0 đơn ứng tuyển; ngược lại đóng tin (`status = 'closed'`, `200`) để bảo toàn lịch sử |

### 3.6. Applications & CV Snapshot
| Method | Endpoint | Middleware / Quyền | Mô tả |
|---|---|---|---|
| `POST` | `/api/jobs/:jobId/applications` | `requireAuth`, `requireRole('candidate')`, `validate` | **Transaction #1:** Kiểm tra job `open` + chống trùng + chụp snapshot CV + tạo đơn `pending` + ghi history + gửi email sau commit. Body: `{ cover_letter? }` → `201` |
| `GET` | `/api/candidate/applications` | `requireAuth`, `requireRole('candidate')`, `validate` | Danh sách đơn của chính ứng viên (`status`, `sortBy`, `sortOrder`, `page`, `limit`) |
| `GET` | `/api/candidate/applications/:id` | `requireAuth`, `requireRole('candidate')`, `validate` | Chi tiết đơn + `status_histories` (kiểm tra ownership) |
| `POST` | `/api/candidate/applications/:id/withdraw` | `requireAuth`, `requireRole('candidate')`, `validate` | Rút đơn (chỉ cho phép trước trạng thái `offered`) |
| `GET` | `/api/companies/:companyId/applications` | `requireAuth`, `requireCompanyMembership('company_admin', 'recruiter')`, `validate` | Danh sách đơn của công ty (`search`, `status`, `job_id`, `sortBy`, `sortOrder`, `page`, `limit`) |
| `GET` | `/api/companies/:companyId/applications/:applicationId` | `requireAuth`, `requireCompanyMembership('company_admin', 'recruiter')`, `validate` | Chi tiết đơn + `status_histories` |
| `PATCH` | `/api/companies/:companyId/applications/:applicationId/status` | `requireAuth`, `requireCompanyMembership('company_admin', 'recruiter')`, `validate` | Chuyển trạng thái theo state machine hợp lệ + ghi history. Body: `{ status, note? }` |
| `GET` | `/api/applications/:id/resume` | `requireAuth`, `validate` | Tải file CV snapshot (chỉ chủ đơn, recruiter/admin của công ty, hoặc interviewer được phân công) |

### 3.7. Interviews, Participants & Feedback
| Method | Endpoint | Middleware / Quyền | Mô tả |
|---|---|---|---|
| `POST` | `/api/companies/:companyId/applications/:applicationId/interviews` | `requireAuth`, `requireCompanyMembership('company_admin', 'recruiter')`, `validate` | **Transaction #2:** Tạo interview + phân công participants cùng công ty + chuyển đơn sang `interviewing` & ghi history + gửi email sau commit |
| `GET` | `/api/companies/:companyId/interviews` | `requireAuth`, `requireCompanyMembership('company_admin', 'recruiter')`, `validate` | Danh sách lịch phỏng vấn của công ty |
| `GET` | `/api/companies/:companyId/interviews/:interviewId` | `requireAuth`, `requireCompanyMembership('company_admin', 'recruiter')`, `validate` | Chi tiết lịch phỏng vấn kèm `participants` & `feedback` |
| `PATCH` | `/api/companies/:companyId/interviews/:interviewId` | `requireAuth`, `requireCompanyMembership('company_admin', 'recruiter')`, `validate` | Cập nhật lịch hoặc trạng thái (`completed`, `cancelled`) |
| `GET` | `/api/interviewer/interviews` | `requireAuth`, `validate` | Danh sách lịch phỏng vấn được phân công cho user hiện tại |
| `GET` | `/api/candidate/interviews` | `requireAuth`, `requireRole('candidate')`, `validate` | Danh sách lịch phỏng vấn của ứng viên hiện tại |
| `POST` | `/api/interviews/:interviewId/feedback` | `requireAuth`, `validate` | Gửi feedback (chỉ participant được phân công; 1 lần/participant). Body: `{ rating (1-5), recommendation, strengths?, weaknesses?, comments }` → `201` |
| `GET` | `/api/interviews/:interviewId/feedback` | `requireAuth`, `validate` | Xem danh sách feedback (Recruiter/Company Admin của công ty hoặc participant được phân công) |

### 3.8. Offers
| Method | Endpoint | Middleware / Quyền | Mô tả |
|---|---|---|---|
| `POST` | `/api/companies/:companyId/applications/:applicationId/offers` | `requireAuth`, `requireCompanyMembership('company_admin', 'recruiter')`, `validate` | Tạo offer mới (`offer_number` tự tăng; hỗ trợ `send_now: true/false`). Body: `{ salary_amount, currency?, start_date, expires_at, benefits?, notes?, send_now? }` → `201` |
| `GET` | `/api/companies/:companyId/offers` | `requireAuth`, `requireCompanyMembership('company_admin', 'recruiter')`, `validate` | Danh sách offer thuộc công ty |
| `POST` | `/api/companies/:companyId/offers/:offerId/send` | `requireAuth`, `requireCompanyMembership('company_admin', 'recruiter')`, `validate` | Gửi offer `draft` → `sent` (chặn 2 offer `sent` song song; chuyển đơn → `offered`; gửi email sau commit) |
| `POST` | `/api/companies/:companyId/offers/:offerId/withdraw` | `requireAuth`, `requireCompanyMembership('company_admin', 'recruiter')`, `validate` | Rút lại offer `draft`/`sent` |
| `GET` | `/api/candidate/offers` | `requireAuth`, `requireRole('candidate')`, `validate` | Danh sách offer đã gửi cho ứng viên hiện tại |
| `POST` | `/api/candidate/offers/:offerId/respond` | `requireAuth`, `requireRole('candidate')`, `validate` | **Transaction #3:** Khóa `applications` (`FOR UPDATE`), kiểm tra ownership & hạn `expires_at`; nếu `accepted` → đơn sang `hired`, các offer khác `superseded`, ghi history, gửi email sau commit. Body: `{ decision: 'accepted'|'declined', response_note? }` |

### 3.9. Dashboard & Email Logs
| Method | Endpoint | Middleware / Quyền | Mô tả |
|---|---|---|---|
| `GET` | `/api/companies/:companyId/dashboard` | `requireAuth`, `requireCompanyMembership('company_admin', 'recruiter')`, `validate` | Thống kê SQL tổng hợp của công ty |
| `GET` | `/api/admin/dashboard` | `requireAuth`, `requireRole('platform_admin')` | Thống kê SQL tổng hợp toàn nền tảng |
| `GET` | `/api/companies/:companyId/email-logs` | `requireAuth`, `requireCompanyMembership('company_admin', 'recruiter')`, `validate` | Nhật ký email của công ty (`event_type`, `status`, `page`, `limit`) |
| `GET` | `/api/admin/email-logs` | `requireAuth`, `requireRole('platform_admin')`, `validate` | Nhật ký email toàn nền tảng (`company_id`, `event_type`, `status`, `page`, `limit`) |
