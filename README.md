# Recruitment Management System (RMS)

**Hệ thống Quản lý Tuyển dụng Đa công ty** xây dựng trên bộ khung **React (Vite)** + **Node.js Express (ESM)** + **MySQL 8+ (`mysql2`, SQL thuần, không ORM)**.

- **Sơ đồ CSDL (ERD):** [docs/erd.png](docs/erd.png)
- **Tài liệu API & Middleware:** [docs/api.md](docs/api.md)
- **Đặc tả thiết kế & kiến trúc:** [docs/superpowers/specs/2026-12-25-rms-architecture-and-erd-design.md](docs/superpowers/specs/2026-12-25-rms-architecture-and-erd-design.md)

---

## 1. Giới thiệu & Tính năng chính

RMS cho phép nhiều công ty vận hành quy trình tuyển dụng độc lập trên cùng một nền tảng với cơ chế **cô lập dữ liệu đa công ty (Multi-Tenant Isolation)** ở cả tầng CSDL (Composite Foreign Keys) và tầng Backend (Custom Middleware `requireCompanyMembership` + Repository Scoping).

### Luồng nghiệp vụ trung tâm dùng để demo
**Candidate nộp hồ sơ → Recruiter xem xét → Lên lịch phỏng vấn → Interviewer gửi Feedback → Recruiter tạo & gửi Offer → Candidate phản hồi → Trạng thái tuyển dụng (`hired`) + Nhật ký Email**

### Các nhóm chức năng đã triển khai
- **Xác thực & Phân quyền đa lớp:** JWT có thời hạn, `bcryptjs`, tách biệt Global Roles (`platform_admin`, `candidate` trong `user_roles`) và Company Roles (`company_admin`, `recruiter`, `interviewer` trong `company_memberships` + `company_membership_roles`). Một tài khoản có thể đồng thời là ứng viên và nhân sự của nhiều công ty.
- **3 Module CRUD đầy đủ:**
  1. `companies` (Platform Admin tạo/xem/sửa/ngừng hoạt động; Company Admin cập nhật công ty mình).
  2. `job_categories` (Platform Admin CRUD, chặn xóa danh mục đang có job sử dụng — `409`).
  3. `jobs` (Recruiter/Company Admin CRUD kèm quan hệ N–N `job_skills`, soft-close nếu đã có đơn).
- **Hồ sơ ứng viên & CV Private:** Lưu CV trong thư mục private ngoài web root, tải xuống qua API có xác thực quyền; **bản chụp CV (snapshot)** độc lập cho từng đơn ứng tuyển.
- **3 Transaction nhiều bước (`withTransaction`):**
  1. Nộp đơn ứng tuyển (kiểm tra job `open` + chống trùng + chụp CV snapshot + tạo `applications` + ghi `application_status_histories`).
  2. Lên lịch phỏng vấn (tạo `interviews` + `interview_participants` + tự chuyển đơn sang `interviewing` + ghi history).
  3. Phản hồi Offer (khóa `SELECT ... FOR UPDATE` trên `applications`, cập nhật offer, đánh dấu `superseded` các offer khác, chuyển đơn sang `hired` và ghi history).
- **Dashboard tổng hợp SQL thực:** Tổng job/open job, tổng đơn, phân bố theo trạng thái, đơn mới 14 ngày gần đây, phỏng vấn sắp tới, offer gửi/chấp nhận và tỷ lệ chấp nhận offer.
- **Tính năng nâng cao — Email thông báo & Email Logs:** Gửi email sau khi transaction commit cho 4 sự kiện (`APPLICATION_RECEIVED`, `INTERVIEW_SCHEDULED`, `OFFER_SENT`, `OFFER_RESPONDED`) bằng `nodemailer` và ghi `email_logs`; lỗi SMTP không bao giờ làm rollback nghiệp vụ.

---

## 2. Công nghệ & Thư viện bổ sung

Giữ nguyên toàn bộ stack bắt buộc của bộ khung (React + Vite + React Router + Axios; Node.js 20+ + Express ESM + Zod + JWT + bcryptjs; MySQL 8+ + `mysql2` SQL thuần, **không dùng ORM**).

| Thư viện bổ sung | Workspace | Lý do bổ sung |
|---|---|---|
| `multer` | `server` | Xử lý upload file CV (`multipart/form-data`), kiểm tra định dạng (`PDF`/`DOC`/`DOCX`), giới hạn dung lượng (mặc định 5MB) và lưu file với tên UUID ngẫu nhiên trong thư mục private. |
| `nodemailer` | `server` | Triển khai tính năng nâng cao gửi email thông báo sự kiện tuyển dụng qua SMTP cấu hình bằng `.env` (mặc định dùng `jsonTransport` an toàn khi chưa cấu hình SMTP thật để demo/test offline). |

**Cải tiến nhỏ ở phần lõi base:**
- `server/src/config/db.js`: Bổ sung helper `withTransaction(fn)` trên `pool` sẵn có.
- `server/src/middlewares/auth.js`: Nâng cấp `requireAuth` kiểm tra trạng thái tài khoản (`active`/`suspended`) và nạp `req.user.roles`.
- `client/src/context/AuthContext.jsx`: Bổ sung `activeCompanyId` (chuyển công ty cho nhân sự thuộc nhiều công ty) và helper kiểm tra vai trò.
- Đã gỡ module mẫu `items` (`server/src/modules/items`, `client/src/pages/Items.jsx`, `client/src/api/items.js`) sau khi các module RMS hoàn thiện; giữ nguyên migration `002_create_items.sql` đã chạy.

---

## 3. Yêu cầu môi trường & Cách cài đặt chạy trên máy sạch

### Yêu cầu
- Node.js ≥ 20
- MySQL 8+ đang chạy local và đã tạo sẵn 1 database rỗng:
  ```sql
  CREATE DATABASE base_app CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  ```

### Các bước chạy lần đầu
```bash
# 1. Cài đặt dependencies cho cả client và server
npm install

# 2. Tạo file cấu hình server/.env (Windows PowerShell)
Copy-Item server/.env.example server/.env
# Mở server/.env và cấu hình DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME và JWT_SECRET (chuỗi ngẫu nhiên dài)

# 3. Chạy migration tạo 18 bảng RMS
npm run migrate

# 4. Nạp dữ liệu mẫu idempotent (chạy lại nhiều lần không lỗi)
npm run seed

# 5. Khởi chạy đồng thời server (:4000) và client (:5173)
npm run dev
```

- **Frontend:** http://localhost:5173
- **Backend:** http://localhost:4000
- **Health Check:** http://localhost:4000/api/health

### Các lệnh khác
| Lệnh | Mô tả |
|---|---|
| `npm run dev` | Chạy đồng thời server & client |
| `npm run migrate` | Áp dụng các file `server/migrations/*.sql` chưa chạy |
| `npm run seed` | Nạp dữ liệu mẫu RMS (idempotent) |
| `npm test` | Chạy toàn bộ bộ test tự động backend (20 test / 5 suites) |
| `npm run build` | Build production cho client (`client/dist`) |
| `npm run start` | Chạy server ở chế độ production |

*(Tùy chọn SMTP thật: điền `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` trong `server/.env` nếu muốn email gửi qua Mailtrap/Ethereal/SMTP thật.)*

---

## 4. Tài khoản Demo (Chỉ dùng cho môi trường học tập)

Mật khẩu chung cho toàn bộ tài khoản seed: **`Demo@12345`**

| Email | Họ tên | Global Role | Công ty & Vai trò công ty | Ghi chú demo |
|---|---|---|---|---|
| `admin@rms.local` | Platform Admin | `platform_admin` | — | Quản lý công ty, danh mục, dashboard toàn hệ thống |
| `company.a@rms.local` | Nguyen Admin TechNova | — | TechNova: `company_admin` | Quản lý công ty TechNova & thành viên |
| `recruiter.a@rms.local` | Tran Recruiter TechNova | — | TechNova: `recruiter` | Đăng tin, xử lý đơn, lên lịch phỏng vấn, gửi offer |
| `interviewer.a@rms.local` | Le TechLead TechNova | — | TechNova: `interviewer` | Interviewer được phân công |
| `interviewer.a2@rms.local` | Pham SeniorDev TechNova | — | TechNova: `interviewer` | Interviewer **không** được phân công (demo lỗi `403`) |
| `recruiter.b@rms.local` | Hoang HR FinCloud | — | FinCloud: `company_admin`, `recruiter`, `interviewer` | Nhân sự Company B (demo cô lập tenant `403`) |
| `candidate1@rms.local` | Vo Minh Anh | `candidate` | — | Ứng viên chính (đã có profile, CV, đơn & offer mẫu) |
| `candidate2@rms.local` | Dang Quoc Bao | `candidate` | — | Ứng viên thứ 2 (demo luồng chính mới & quyền sở hữu chéo) |
| `multi@rms.local` | Bui Da Vai Tro | `candidate` | TechNova: `recruiter`; FinCloud: `interviewer` | Demo 1 user có nhiều vai trò & chuyển đổi công ty |

---

## 5. Kịch bản Demo

### Kịch bản chính (Luồng E2E không lỗi)
1. Mở http://localhost:5173/jobs (chưa cần đăng nhập) → tìm kiếm/lọc tin đang tuyển.
2. Đăng nhập `candidate2@rms.local` / `Demo@12345` → vào **Hồ sơ & CV** kiểm tra/cập nhật profile và CV.
3. Vào **Việc làm đang tuyển**, chọn tin `Frontend React Developer` (TechNova) → nộp hồ sơ.
4. Vào **Đơn ứng tuyển** → xác nhận đơn ở trạng thái `pending`, có lịch sử ban đầu và tải được bản chụp CV.
5. Đăng nhập `recruiter.a@rms.local` → vào **Hồ sơ ứng viên** → chọn đơn vừa nộp → chuyển sang `reviewing` → bấm **Lên lịch phỏng vấn**, phân công `Le TechLead TechNova` → đơn tự động chuyển `interviewing`.
6. Đăng nhập `interviewer.a@rms.local` → vào **Lịch được phân công** → tải CV ứng viên và gửi đánh giá (`5/5`, `Strong Hire`).
7. Đăng nhập lại `recruiter.a@rms.local` → xem đánh giá tại **Lịch phỏng vấn** → vào **Hồ sơ ứng viên** bấm **Tạo & Gửi Offer** → đơn chuyển `offered`.
8. Đăng nhập `candidate2@rms.local` → vào **Đề nghị nhận việc** → bấm **Chấp nhận Offer**.
9. Xác nhận đơn ứng tuyển chuyển sang **`hired`**, lịch sử trạng thái đủ 5 bước và **Tổng quan (Dashboard)** của Recruiter cập nhật số liệu + hiển thị đầy đủ bản ghi trong **Nhật ký gửi Email**.

### 4 Tình huống lỗi cần trình diễn
1. **Ứng tuyển trùng / Job đã đóng (`409`):** `candidate2@rms.local` nộp lại vào tin vừa ứng tuyển (trả `409 DUPLICATE_APPLICATION`), hoặc gọi `POST /api/jobs/3/applications` vào tin đã đóng (trả `409 JOB_NOT_OPEN`).
2. **Cô lập dữ liệu đa công ty (`403`):** Dùng token của `recruiter.b@rms.local` (FinCloud) gọi `GET /api/companies/1/applications` hoặc `GET /api/companies/1/dashboard` (TechNova) → trả `403 FORBIDDEN`.
3. **Interviewer không được phân công gửi feedback (`403`):** Dùng token của `interviewer.a2@rms.local` gọi `POST /api/interviews/:id/feedback` cho buổi phỏng vấn chỉ giao cho `interviewer.a@rms.local` → trả `403 NOT_ASSIGNED_INTERVIEWER`.
4. **Quyền sở hữu chéo & rút đơn sau Offer (`403` / `409`):** `candidate1@rms.local` gọi tải CV hoặc phản hồi offer của `candidate2@rms.local` → trả `403 FORBIDDEN`; Candidate cố rút đơn đã ở trạng thái `offered` → trả `409 CANNOT_WITHDRAW`.
