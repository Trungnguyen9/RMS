# Phase 1 — RMS Analysis, Architecture & Database Design Specification

**Project:** Recruitment Management System (RMS) — Multi-Company Recruitment Platform  
**Date:** 2026-12-25  
**Status:** Draft — Pending Student Approval (Gate before Phase 2 Migrations)  
**Stack:** React (Vite) + Express (ESM) + MySQL 8+ (`mysql2`, Raw Parameterized SQL, No ORM)

---

## 1. Approved Decisions Log (from Phase 0)

| # | Decision | Status |
|---|---|---|
| D1 | Khởi tạo Git repo trong `base_react_express-main/` với baseline commit trên `main`, phát triển theo nhánh `feat/*`. | Approved & Done (`8aa9d77`) |
| D2 | Bổ sung `multer` (upload CV private) và `nodemailer` (email sự kiện), ghi rõ lý do trong `README.md`. | Approved |
| D3 | `GET /api/jobs` và `GET /api/jobs/:id` cho phép xem công khai (chỉ hiển thị tin `open`); ứng tuyển yêu cầu đăng nhập. | Approved |
| D4 | Candidate chỉ được rút hồ sơ (`withdrawn`) trước khi có `offered` (từ `pending`, `reviewing`, `shortlisted`, `interviewing`). | Approved |
| D5 | Cơ sở dữ liệu 100% SQL thuần (`mysql2` + `?` placeholders), không dùng ORM. | Approved |

---

## 2. Requirements Traceability Matrix (RTM)

| ID | Yêu cầu (`requirement.md`) | Module RMS | Triển khai dự kiến | Test Case chính | Bằng chứng Demo |
|---|---|---|---|---|---|
| R1 | ≥ 2 nhóm người dùng khác quyền | `auth`, `users`, `memberships` | Global roles (`platform_admin`, `candidate`) + Company roles (`company_admin`, `recruiter`, `interviewer`) | Login 5 vai trò | Đăng nhập từng tài khoản seed |
| R2 | Auth JWT có hạn, 401 khi thiếu/sai/hết hạn | `auth`, `middlewares/auth.js` | Giữ `requireAuth`, `bcrypt`, `JWT_EXPIRES_IN`, FE tự về `/login` khi 401 | No token / bad token / expired → `401` | Test API trực tiếp + UI |
| R3 | Phân quyền backend + `requireRole` → 403 | `middlewares/requireRole.js` | Gắn trên route theo global role | Candidate gọi API Admin/Recruiter → `403` | Test API trả `403` |
| R4 | ≥ 1 Custom Middleware gắn vào route | `middlewares/requireCompanyMembership.js` | Xác thực membership active + company role + gắn `req.membership` | Staff Company A truy cập Company B → `403` | Kịch bản lỗi demo #2 |
| R5 | Ownership check | `candidates`, `applications`, `interviews`, `offers` | Service/middleware kiểm tra chủ hồ sơ hoặc interviewer được phân công | Candidate A đọc đơn/offer Candidate B → `403`; Interviewer ngoài gửi feedback → `403` | Kịch bản lỗi demo #3 & #4 |
| R6 | ≥ 4 bảng nghiệp vụ, ≥ 1 N–N, 3NF, `id/created_at/updated_at` | Database (18 bảng) | 18 bảng `snake_case`, 3NF, N–N `job_skills` & `company_memberships` | `npm run migrate` & `seed` idempotent | `docs/erd.png` + MySQL schema |
| R7 | ≥ 3 module CRUD đầy đủ | `companies`, `job_categories`, `jobs` | Đủ Create/Read/Update/Delete (soft-delete có tài liệu với `companies`/`jobs`) | CRUD API + Zod `400` | Demo UI + API |
| R8 | Pagination, Search/Filter, Sort | `jobs`, `applications`, `companies`, `memberships` | Server-side `page`, `limit`, filter, sort theo whitelist | Filter + sort + invalid sort → `400` | Danh sách trên UI |
| R9 | ≥ 1 Transaction nhiều bước | `applications`, `interviews`, `offers` | 3 transaction qua `withTransaction` (`db.js`) | Giả lập lỗi giữa chừng → rollback sạch | Kiểm tra DB sau lỗi |
| R10 | Dashboard aggregation từ CSDL | `dashboard` | SQL `COUNT`, `GROUP BY`, tỷ lệ chấp nhận offer | Khớp dữ liệu thực DB | Trang Dashboard |
| R11 | ≥ 1 tính năng nâng cao | `email` (+ `resumes` private) | Gửi email sau commit + `email_logs` | Email fail không rollback nghiệp vụ | Bảng `email_logs` + hộp thư test |
| R12 | Luồng chính mượt + ≥ 3 kịch bản lỗi | End-to-End RMS | Candidate Apply → Review → Interview → Feedback → Offer → Hired | E2E lặp nhiều lần, không 500, khóa nút submit | Demo trực tiếp |
| R13 | Tài liệu & chạy sạch theo README | Docs | `README.md`, `docs/erd.png`, `docs/api.md`, `.env.example` | Fresh run pass | Bộ tài liệu khớp code |

---

## 3. Business Rules (Quy tắc nghiệp vụ)

1. **Tài khoản & Vai trò toàn hệ thống:**
   - Mỗi `email` duy nhất một tài khoản trong `users`.
   - Tài khoản bị khóa (`users.status = 'suspended'`) không thể đăng nhập và bị từ chối ở `requireAuth` (`403 ACCOUNT_SUSPENDED`).
   - Khi tự đăng ký (`/api/auth/register`), hệ thống mặc định gán global role `candidate` trong `user_roles`.
   - Một tài khoản có thể vừa là `candidate` vừa là nhân sự của một hoặc nhiều công ty.
2. **Công ty & Thành viên (Multi-Company):**
   - Một user chỉ có tối đa một `company_memberships` trong cùng một công ty (`UNIQUE(company_id, user_id)`).
   - Một membership có thể có nhiều company roles (`company_admin`, `recruiter`, `interviewer`).
   - Membership bị ngừng (`status = 'inactive'`) không được thực hiện thao tác mới nhưng toàn bộ lịch sử nghiệp vụ (jobs đã tạo, interviews đã chấm, offers đã gửi) được giữ nguyên.
   - Công ty bị ngừng (`companies.status = 'inactive'`) không thể tạo job mới hoặc nhận application mới.
3. **Hồ sơ ứng viên & CV Snapshot:**
   - Mỗi user có tối đa 1 `candidate_profiles` và tối đa 1 CV hiện tại trong `resumes`.
   - File CV lưu trong thư mục private (ngoài web root), đặt tên ngẫu nhiên, chỉ chấp nhận PDF/DOC/DOCX và giới hạn dung lượng (mặc định 5 MB).
   - Khi ứng tuyển, hệ thống **copy file CV hiện tại sang thư mục snapshot riêng** và lưu metadata (`resume_original_name`, `resume_file_path`, `resume_mime_type`, `resume_file_size`) vào `applications`. Thay đổi hoặc xóa CV hiện tại không ảnh hưởng tới CV đã nộp của các application cũ.
4. **Tin tuyển dụng, Danh mục & Kỹ năng:**
   - `job_categories` và `skills` dùng chung toàn nền tảng (Platform Admin quản lý `job_categories`; `skills` được seed sẵn và có API tra cứu/tạo mới).
   - `job_categories` chỉ cho phép xóa vật lý khi không có `jobs` nào tham chiếu (`409 CATEGORY_IN_USE`).
   - `jobs` thuộc đúng 1 công ty, gắn nhiều `skills` qua `job_skills`.
   - Chỉ job có `status = 'open'` thuộc công ty `active` mới được hiển thị công khai và cho phép ứng tuyển. Job `draft` hoặc `closed` từ chối mọi application mới (`409 JOB_NOT_OPEN`).
5. **Ứng tuyển & Lịch sử trạng thái:**
   - Một Candidate chỉ được ứng tuyển tối đa 1 lần vào cùng 1 Job (`UNIQUE(job_id, candidate_profile_id)`).
   - Candidate phải có `candidate_profiles` và CV hiện tại (`resumes`) trước khi ứng tuyển (trả `400 PROFILE_OR_RESUME_REQUIRED` nếu thiếu).
   - Mọi thay đổi trạng thái application đều phải đi qua service, kiểm tra bảng chuyển trạng thái hợp lệ và ghi 1 dòng vào `application_status_histories`.
6. **Phỏng vấn, Phân công & Feedback:**
   - Chỉ Recruiter/Company Admin cùng công ty mới được lên lịch phỏng vấn cho application ở trạng thái `reviewing`, `shortlisted`, hoặc `interviewing`.
   - Khi tạo interview đầu tiên (nếu application chưa ở `interviewing`), tự động chuyển application sang `interviewing` và ghi status history trong cùng transaction.
   - Mọi `interview_participants` phải là `company_memberships` đang `active` thuộc **cùng công ty** và có vai trò `interviewer` (hoặc `recruiter`/`company_admin` nếu kiêm nhiệm — mặc định yêu cầu có role `interviewer`).
   - Chỉ participant được phân công mới được gửi `interview_feedback` (mỗi participant tối đa 1 feedback cho mỗi interview). Không thể gửi feedback cho interview đã `cancelled`.
7. **Offer & Phản hồi Offer:**
   - Một application có thể có nhiều phiên bản offer (`offer_number` tăng dần: 1, 2, ...).
   - Không thể gửi (`sent`) một offer mới khi application đang có offer khác ở trạng thái `sent` (phải `withdraw` hoặc đánh dấu `superseded` offer cũ trước).
   - Chỉ Candidate sở hữu application mới được phản hồi (`accepted` / `declined`) offer ở trạng thái `sent` và chưa quá `expires_at`.
   - Khi Candidate chấp nhận (`accepted`): trong 1 transaction (khóa dòng `applications` bằng `SELECT ... FOR UPDATE`), cập nhật offer → `accepted`, các offer còn lại ở `draft`/`sent` → `superseded`, application → `hired`, và ghi `application_status_histories`. DB bảo vệ bổ sung bằng unique constraint đảm bảo tối đa 1 offer `accepted` cho mỗi application.
8. **Email Notification:**
   - Gửi email **sau khi** database transaction commit thành công (không bao giờ gọi SMTP trong lúc transaction đang mở).
   - Mọi lần gửi (thành công/thất bại) đều ghi vào `email_logs`. Lỗi email không làm rollback kết quả nghiệp vụ.

---

## 4. Roles, Permissions & Middleware Architecture

### 4.1. Phân tách vai trò

- **Global Roles (`user_roles`):**
  - `platform_admin`: Quản lý công ty (`companies`), danh mục (`job_categories`), xem danh sách user/khóa tài khoản, xem dashboard tổng quan nền tảng.
  - `candidate`: Quản lý hồ sơ ứng viên, upload/thay CV, ứng tuyển, xem & rút đơn của mình, xem lịch phỏng vấn của mình, phản hồi offer của mình.
- **Company Roles (`company_membership_roles`, gắn với `company_memberships`):**
  - `company_admin`: Quản lý thông tin công ty của mình, quản lý thành viên & gán vai trò công ty, xem dashboard công ty.
  - `recruiter`: Quản lý `jobs`, xem/xử lý `applications`, tải CV của ứng viên thuộc công ty, lên lịch `interviews` & phân công interviewer, xem `feedback`, tạo/gửi/rút `offers`, xem dashboard công ty.
  - `interviewer`: Xem danh sách `interviews` được phân công, xem hồ sơ/CV của application liên quan, gửi & xem `interview_feedback`.

### 4.2. Chuỗi Middleware chuẩn

```text
requireAuth
  → requireRole(...globalRoles)                 // Route toàn hệ thống (VD: platform_admin, candidate)
  → requireCompanyMembership(...companyRoles)   // Custom middleware: kiểm tra companyId + membership active + role
  → validate({ params, query, body })           // Zod validation (tái sử dụng từ base)
  → asyncHandler(controller.action)
  → errorHandler / notFound                     // Tập trung (tái sử dụng từ base)
```

- **`requireAuth`** (nâng cấp từ base): Xác thực JWT, nạp `user.status` và `globalRoles` từ DB (hoặc kiểm tra active) → gắn `req.user = { id, email, name, status, roles }`. Nếu tài khoản `suspended` → `403`.
- **`requireRole(...roles)`** (mới): Kiểm tra `req.user.roles` có ít nhất 1 vai trò hợp lệ → nếu không trả `403 FORBIDDEN`.
- **`requireCompanyMembership(...allowedCompanyRoles)`** (custom middleware bắt buộc): Lấy `companyId` từ `req.params.companyId` (hoặc context route công ty), truy vấn `company_memberships` + `company_membership_roles`, xác nhận `membership.status === 'active'` và có ít nhất 1 vai trò trong `allowedCompanyRoles` (nếu có truyền). Gắn `req.membership = { id, companyId, userId, roles }` để service dùng trực tiếp (`created_by_membership_id`, tenant scoping). Không thuộc công ty hoặc không đủ role → `403 FORBIDDEN`.
- **Resource Ownership / Assignment Check:** Thực hiện trong service (hoặc middleware chuyên biệt cho route không có `:companyId` như `/api/applications/:id/resume`, `/api/interviews/:interviewId/feedback`, `/api/offers/:offerId/respond`).

---

## 5. State Machines (Chuyển trạng thái hợp lệ)

### 5.1. Application Status Lifecycle

| Trạng thái hiện tại | Chuyển sang hợp lệ | Ai được phép | Ghi chú |
|---|---|---|---|
| *(mới tạo)* | `pending` | `candidate` (apply) | Ghi history `from_status = NULL → pending` |
| `pending` | `reviewing`, `shortlisted`, `rejected` | `recruiter` / `company_admin` | Sàng lọc ban đầu |
| `pending` | `withdrawn` | `candidate` (chủ đơn) | Candidate tự rút |
| `reviewing` | `shortlisted`, `interviewing`, `rejected` | `recruiter` / `company_admin` | Chuyển `interviewing` tự động khi tạo interview |
| `reviewing` | `withdrawn` | `candidate` (chủ đơn) | Trước `offered` |
| `shortlisted` | `interviewing`, `offered`, `rejected` | `recruiter` / `company_admin` | Có thể lên lịch interview hoặc gửi offer |
| `shortlisted` | `withdrawn` | `candidate` (chủ đơn) | Trước `offered` |
| `interviewing` | `offered`, `rejected` | `recruiter` / `company_admin` | Chuyển `offered` tự động khi gửi offer |
| `interviewing` | `withdrawn` | `candidate` (chủ đơn) | Trước `offered` |
| `offered` | `hired`, `rejected` | Hệ thống (khi accept offer) / `recruiter` | **Không** cho `withdrawn` theo quyết định D4 |
| `hired`, `rejected`, `withdrawn` | *(trạng thái kết thúc)* | — | Mọi chuyển tiếp trả `409 INVALID_STATUS_TRANSITION` |

### 5.2. Interview Status Lifecycle

- `scheduled` → `completed` | `cancelled` (Recruiter / Company Admin).
- `completed`, `cancelled` → *(kết thúc)*.

### 5.3. Offer Status Lifecycle

- `draft` → `sent` | `withdrawn` (Recruiter / Company Admin). Khi chuyển `sent`, application chuyển sang `offered` (nếu chưa ở `offered`) và ghi history.
- `sent` → `accepted` | `declined` (Candidate sở hữu application, khi chưa quá `expires_at`).
- `sent` → `withdrawn` | `superseded` | `expired` (Recruiter/Admin rút hoặc tạo bản mới thay thế; hệ thống kiểm tra hết hạn).
- `accepted`, `declined`, `expired`, `withdrawn`, `superseded` → *(kết thúc)*.

---

## 6. Database Design & ERD (18 Core Tables — 3NF, Raw MySQL 8+)

### 6.1. Entity Relationship Diagram (Mermaid)

```mermaid
erDiagram
    users ||--o{ user_roles : "has global roles"
    users ||--o{ company_memberships : "belongs to companies"
    users ||--o| candidate_profiles : "has profile"
    users ||--o{ application_status_histories : "changes status"

    companies ||--o{ company_memberships : "has members"
    companies ||--o{ jobs : "posts jobs"
    companies ||--o{ applications : "receives"
    companies ||--o{ interviews : "hosts"
    companies ||--o{ offers : "issues"
    companies ||--o{ email_logs : "logs"

    company_memberships ||--o{ company_membership_roles : "has company roles"
    company_memberships ||--o{ jobs : "creates"
    company_memberships ||--o{ interviews : "schedules"
    company_memberships ||--o{ interview_participants : "assigned to"
    company_memberships ||--o{ offers : "creates"

    candidate_profiles ||--o| resumes : "has current CV"
    candidate_profiles ||--o{ applications : "submits"

    job_categories ||--o{ jobs : "categorizes"
    jobs ||--o{ job_skills : "requires"
    skills ||--o{ job_skills : "tagged on"
    jobs ||--o{ applications : "receives"

    resumes |o--o{ applications : "source CV (nullable)"
    applications ||--o{ application_status_histories : "tracks history"
    applications ||--o{ interviews : "has rounds"
    applications ||--o{ offers : "has versions"

    interviews ||--o{ interview_participants : "has interviewers"
    interview_participants ||--o| interview_feedback : "submits feedback"
```

### 6.2. Danh sách bảng, PK, FK, Unique & Index

*(Mọi bảng đều dùng `ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`, có `id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY`, `created_at TIMESTAMP`, `updated_at TIMESTAMP`.)*

| # | Bảng | Trách nhiệm | Cột chính (ngoài `id`, timestamps) | Foreign Keys | Unique & Indexes quan trọng |
|---|---|---|---|---|---|
| 1 | `users` *(đã có)* | Tài khoản đăng nhập | `email`, `password_hash`, `name`, **`status`** (`active`/`suspended`, thêm qua migration mới) | — | `UQ(email)`, `IDX(status)` |
| 2 | `user_roles` | Vai trò toàn hệ thống | `user_id`, `role` (`platform_admin`, `candidate`) | `user_id → users(id)` | `UQ(user_id, role)`, `IDX(role)` |
| 3 | `companies` | Công ty (tenant) | `name`, `slug`, `description`, `website`, `industry`, `location`, `status` (`active`/`inactive`) | — | `UQ(slug)`, `IDX(status, created_at)` |
| 4 | `company_memberships` | Thành viên công ty | `company_id`, `user_id`, `status` (`active`/`inactive`) | `company_id → companies(id)`, `user_id → users(id)` | `UQ(company_id, user_id)`, `UQ(id, company_id)`, `IDX(user_id, status)` |
| 5 | `company_membership_roles` | Vai trò trong công ty | `company_membership_id`, `role` (`company_admin`, `recruiter`, `interviewer`) | `company_membership_id → company_memberships(id)` | `UQ(company_membership_id, role)` |
| 6 | `candidate_profiles` | Hồ sơ ứng viên (1–0..1 user) | `user_id`, `phone`, `headline`, `summary`, `years_of_experience`, `location`, `linkedin_url`, `portfolio_url` | `user_id → users(id)` | `UQ(user_id)` |
| 7 | `resumes` | CV hiện tại của ứng viên | `candidate_profile_id`, `original_name`, `stored_name`, `file_path`, `mime_type`, `file_size` | `candidate_profile_id → candidate_profiles(id)` | `UQ(candidate_profile_id)` |
| 8 | `job_categories` | Danh mục nghề nghiệp | `name`, `slug`, `description` | — | `UQ(name)`, `UQ(slug)` |
| 9 | `skills` | Danh mục kỹ năng | `name`, `slug` | — | `UQ(name)`, `UQ(slug)` |
| 10 | `jobs` | Tin tuyển dụng | `company_id`, `category_id`, `created_by_membership_id`, `title`, `slug`, `description`, `requirements`, `location`, `employment_type`, `work_mode`, `salary_min`, `salary_max`, `currency`, `status` (`draft`/`open`/`closed`), `published_at`, `closed_at` | `company_id → companies(id)`, `category_id → job_categories(id)`, `(created_by_membership_id, company_id) → company_memberships(id, company_id)` | `UQ(id, company_id)`, `UQ(company_id, slug)`, `IDX(status, published_at)`, `IDX(company_id, status)`, `IDX(category_id)` |
| 11 | `job_skills` | N–N Job–Skill | `job_id`, `skill_id` | `job_id → jobs(id) ON DELETE CASCADE`, `skill_id → skills(id)` | `UQ(job_id, skill_id)`, `IDX(skill_id)` |
| 12 | `applications` | Đơn ứng tuyển + Snapshot CV | `company_id`, `job_id`, `candidate_profile_id`, `resume_id` (nullable), `resume_original_name`, `resume_file_path`, `resume_mime_type`, `resume_file_size`, `cover_letter`, `status`, `applied_at` | `(job_id, company_id) → jobs(id, company_id)`, `candidate_profile_id → candidate_profiles(id)`, `resume_id → resumes(id) ON DELETE SET NULL` | `UQ(job_id, candidate_profile_id)`, `UQ(id, company_id)`, `IDX(company_id, status, applied_at)`, `IDX(candidate_profile_id, applied_at)` |
| 13 | `application_status_histories` | Lịch sử trạng thái đơn | `application_id`, `from_status` (nullable), `to_status`, `changed_by_user_id`, `note` | `application_id → applications(id)`, `changed_by_user_id → users(id)` | `IDX(application_id, created_at)` |
| 14 | `interviews` | Lịch phỏng vấn | `company_id`, `application_id`, `scheduled_by_membership_id`, `round_number`, `title`, `scheduled_at`, `duration_minutes`, `mode`, `location_or_link`, `notes`, `status` (`scheduled`/`completed`/`cancelled`) | `(application_id, company_id) → applications(id, company_id)`, `(scheduled_by_membership_id, company_id) → company_memberships(id, company_id)` | `UQ(id, company_id)`, `IDX(company_id, scheduled_at)`, `IDX(application_id)` |
| 15 | `interview_participants` | Nhân sự phỏng vấn | `company_id`, `interview_id`, `company_membership_id`, `participant_role` (`lead`/`interviewer`/`observer`) | `(interview_id, company_id) → interviews(id, company_id)`, `(company_membership_id, company_id) → company_memberships(id, company_id)` | `UQ(interview_id, company_membership_id)`, `IDX(company_membership_id)` |
| 16 | `interview_feedback` | Đánh giá phỏng vấn | `interview_participant_id`, `rating` (1–5), `recommendation` (`strong_hire`/`hire`/`neutral`/`no_hire`), `strengths`, `weaknesses`, `comments`, `submitted_at` | `interview_participant_id → interview_participants(id)` | `UQ(interview_participant_id)` |
| 17 | `offers` | Đề nghị nhận việc (có version) | `company_id`, `application_id`, `created_by_membership_id`, `offer_number`, `salary_amount`, `currency`, `start_date`, `expires_at`, `benefits`, `notes`, `status`, `sent_at`, `responded_at`, `response_note`, `accepted_application_id` *(GENERATED STORED)* | `(application_id, company_id) → applications(id, company_id)`, `(created_by_membership_id, company_id) → company_memberships(id, company_id)` | `UQ(application_id, offer_number)`, `UQ(accepted_application_id)` *(tối đa 1 offer accepted/application)*, `IDX(company_id, status)` |
| 18 | `email_logs` | Nhật ký gửi email | `company_id` (nullable), `event_type`, `recipient_email`, `subject`, `related_entity_type`, `related_entity_id`, `status` (`sent`/`failed`), `provider_message_id`, `error_message`, `sent_at` | `company_id → companies(id) ON DELETE SET NULL` | `IDX(company_id, created_at)`, `IDX(event_type, status)` |

### 6.3. Chiến lược Cô lập dữ liệu đa công ty (Tenant Isolation)

Hai lớp bảo vệ độc lập:
1. **Tầng Database (Composite Foreign Keys):**
   - `company_memberships(id, company_id)` đảm bảo người tạo job, người lên lịch interview, interviewer được phân công, và người tạo offer **bắt buộc thuộc cùng công ty** với bản ghi đó.
   - `jobs(id, company_id)` → `applications(job_id, company_id)` → `interviews(application_id, company_id)` & `offers(application_id, company_id)` → `interview_participants(interview_id, company_id)` đảm bảo không thể gán chéo bản ghi giữa Company A và Company B ở tầng CSDL.
2. **Tầng Application (Middleware + Repository Scoping):**
   - Mọi route công ty đều đi qua `requireCompanyMembership`.
   - Mọi câu lệnh SQL trong repository của tài nguyên thuộc công ty đều ràng buộc `WHERE company_id = ?`.

### 6.4. Chiến lược Bảo toàn dữ liệu lịch sử

- **Không hard-delete** `users`, `companies`, `company_memberships`, `jobs` (đã có application), `applications`, `application_status_histories`, `interviews`, `interview_feedback`, `offers`, `email_logs`.
- Dùng trạng thái (`inactive`, `suspended`, `closed`, `cancelled`, `withdrawn`, `superseded`) thay cho xóa vật lý.
- File CV snapshot của `applications` lưu riêng trong `server/storage/resumes/snapshots/` độc lập với `server/storage/resumes/current/`.

### 6.5. Tác động lên Starter Code & Bảng hiện có

- `001_create_users.sql` và `002_create_items.sql`: **Giữ nguyên tuyệt đối, không sửa.**
- Tạo các migration mới bắt đầu từ `003_...sql` (`ALTER TABLE users ADD COLUMN status ...`, tạo 17 bảng RMS).
- Bảng `items` và module `server/src/modules/items` giữ nguyên tạm thời để tham khảo, chỉ tạo migration xóa/dọn ở cuối Phase 5 khi các module RMS đã hoàn thiện.
- `server/src/config/db.js`: Bổ sung thêm `withTransaction(callback)` (không phá vỡ `query`, `execute`, `pool`, `pingDb`).
- `server/src/modules/auth/*` & `users.repository.js`: Mở rộng để trả `roles` và `memberships` trong `/api/auth/login`, `/api/auth/register`, `/api/auth/me`, và mặc định gán `candidate` khi register.

---

## 7. API Architecture Overview

Tất cả endpoint dùng tiền tố `/api`, response danh sách dạng `{ data, page, limit, total }`, lỗi dạng `{ error: { code, message, details? } }`.

| Nhóm | Endpoint chính | Quyền / Middleware |
|---|---|---|
| **Auth** | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` | Public (`register`/`login`), `requireAuth` (`me`) |
| **Platform Admin — Companies** | `GET/POST /api/companies`, `GET/PATCH/DELETE /api/companies/:companyId` | `requireAuth`, `requireRole('platform_admin')` (Company Admin xem/sửa công ty mình qua `/api/companies/:companyId`) |
| **Memberships** | `GET/POST /api/companies/:companyId/memberships`, `PATCH /api/companies/:companyId/memberships/:membershipId` | `requireAuth`, `requireCompanyMembership('company_admin')` |
| **Job Categories & Skills** | `GET /api/job-categories` (Public), `POST/PATCH/DELETE /api/job-categories/:id` (`platform_admin`); `GET /api/skills` (Public), `POST /api/skills` (`requireAuth`) | Xem công khai; quản trị danh mục cho `platform_admin` |
| **Candidate Profile & CV** | `GET/PUT /api/candidate/profile`, `GET/POST /api/candidate/resume`, `GET /api/candidate/resume/download` | `requireAuth`, `requireRole('candidate')` |
| **Public Jobs** | `GET /api/jobs` (search, category, skill, location, work_mode, sort, pagination), `GET /api/jobs/:id` | Public (chỉ trả job `open` của công ty `active`) |
| **Company Jobs (CRUD)** | `GET/POST /api/companies/:companyId/jobs`, `GET/PATCH/DELETE /api/companies/:companyId/jobs/:jobId` | `requireAuth`, `requireCompanyMembership('company_admin', 'recruiter')` |
| **Applications** | `POST /api/jobs/:jobId/applications` (Tx), `GET /api/candidate/applications`, `GET /api/candidate/applications/:id`, `POST /api/candidate/applications/:id/withdraw` | `requireAuth`, `requireRole('candidate')` + ownership |
| **Company Applications** | `GET /api/companies/:companyId/applications`, `GET /api/companies/:companyId/applications/:id`, `PATCH /api/companies/:companyId/applications/:id/status`, `GET /api/applications/:id/resume` | `requireAuth`, `requireCompanyMembership('company_admin', 'recruiter')` (`resume` cho phép chủ đơn + recruiter/interviewer được phân công) |
| **Interviews & Feedback** | `POST /api/companies/:companyId/applications/:applicationId/interviews` (Tx), `GET/PATCH /api/companies/:companyId/interviews[/:id]`, `GET /api/interviewer/interviews`, `POST /api/interviews/:interviewId/feedback`, `GET /api/interviews/:interviewId/feedback` | Recruiter/Admin tạo & sửa; Interviewer được phân công xem & gửi feedback |
| **Offers** | `POST /api/companies/:companyId/applications/:applicationId/offers`, `POST /api/companies/:companyId/offers/:offerId/send`, `POST /api/companies/:companyId/offers/:offerId/withdraw`, `GET /api/candidate/offers`, `POST /api/candidate/offers/:offerId/respond` (Tx) | Recruiter/Admin quản lý; Candidate chủ đơn xem & phản hồi |
| **Dashboard** | `GET /api/companies/:companyId/dashboard`, `GET /api/admin/dashboard` | Company Admin/Recruiter (theo công ty); Platform Admin (toàn hệ thống) |
| **Email Logs** | `GET /api/companies/:companyId/email-logs`, `GET /api/admin/email-logs` | Company Admin/Recruiter; Platform Admin |

---

## 8. Unresolved Assumptions (`Needs Lecturer Confirmation`)

Các điểm chưa quy định cứng trong `requirement.md` (ghi nhận theo mục 19 của `RMS_Project_Overview_Optimized.md`, hiện áp dụng mặc định hợp lý trong thiết kế trên):

1. `Needs Lecturer Confirmation`: Mô hình nhiều vai trò trên một membership (`company_membership_roles`) vs 1 vai trò/nhân viên → *Mặc định chọn nhiều vai trò.*
2. `Needs Lecturer Confirmation`: Công ty do Platform Admin tạo vs tự đăng ký → *Mặc định Platform Admin tạo.*
3. `Needs Lecturer Confirmation`: Thêm thành viên đã có tài khoản là đủ hay bắt buộc invitation email → *Mặc định thêm trực tiếp (không tạo bảng `company_invitations`).*
4. `Needs Lecturer Confirmation`: Email demo dùng Ethereal/SMTP test + `email_logs` có đạt yêu cầu tính năng nâng cao không → *Mặc định dùng `nodemailer` cấu hình qua `.env` (hỗ trợ cả SMTP thật và Ethereal).*
5. `Needs Lecturer Confirmation`: Giới hạn định dạng/dung lượng CV → *Mặc định PDF/DOC/DOCX, tối đa 5 MB.*

