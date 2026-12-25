# Recruitment Management System (RMS)
## Tài liệu tổng quan và kiến trúc tối ưu cho bài tập lớn

**Phiên bản:** Optimized  
**Mục đích:** Tài liệu định hướng chính để phân tích, thiết kế, triển khai và bảo vệ đồ án RMS.

> Tài liệu này được tối ưu dựa trên `README.md`, `requirement.md` của bộ base và các quyết định thiết kế đã thảo luận. Các yêu cầu công nghệ bắt buộc của học phần được giữ nguyên. Những nội dung chưa được quy định rõ được đánh dấu **Cần xác nhận với giảng viên**.

---

# 1. Tổng quan dự án

## 1.1. Tên đề tài

**Recruitment Management System (RMS) – Hệ thống quản lý tuyển dụng đa công ty.**

## 1.2. Bài toán

Quy trình tuyển dụng thường liên quan đến nhiều nhóm người dùng và nhiều bước: đăng tin, tiếp nhận hồ sơ, sàng lọc, phỏng vấn, đánh giá và gửi đề nghị nhận việc. Nếu quản lý rời rạc, công ty khó theo dõi tiến độ ứng viên, lịch sử xử lý và trách nhiệm của từng nhân sự.

RMS cung cấp một nền tảng web để nhiều công ty quản lý quy trình tuyển dụng của riêng mình. Ứng viên có thể tìm việc, nộp hồ sơ và theo dõi kết quả; nhân sự công ty có thể quản lý tin tuyển dụng, xử lý hồ sơ và phối hợp phỏng vấn.

## 1.3. Mục tiêu

- Quản lý nhiều công ty trên cùng một hệ thống, dữ liệu giữa các công ty được cô lập.
- Quản lý tài khoản, vai trò và thành viên công ty.
- Quản lý hồ sơ ứng viên, CV và tin tuyển dụng.
- Theo dõi application xuyên suốt các giai đoạn tuyển dụng.
- Lên lịch phỏng vấn, phân công người phỏng vấn và lưu feedback.
- Tạo, gửi và ghi nhận phản hồi offer.
- Có dashboard thống kê các số liệu tuyển dụng chính.
- Gửi email cho một số sự kiện quan trọng trong quy trình.

## 1.4. Tính năng chính dùng để demo

**Luồng tuyển dụng từ ứng tuyển đến kết quả tuyển dụng:**

`Candidate nộp hồ sơ → Recruiter xem xét → lên lịch Interview → Interviewer gửi Feedback → Recruiter gửi Offer → Candidate phản hồi`

Đây là luồng trung tâm phải hoạt động hoàn chỉnh, nhất quán dữ liệu và có thể demo lặp lại trên dữ liệu seed. Các tính năng khác hỗ trợ cho luồng này.

## 1.5. Phạm vi và giới hạn

### Trong phạm vi

- Một nền tảng, nhiều công ty.
- Một tài khoản có thể là Candidate và đồng thời là nhân sự của một hoặc nhiều công ty.
- Phân quyền theo vai trò và phạm vi công ty.
- Một CV hiện tại cho mỗi hồ sơ ứng viên; application lưu bản chụp CV tại thời điểm ứng tuyển.
- Một application có thể có nhiều lần gửi offer nếu cần điều chỉnh đề nghị.
- Email thông báo là tính năng nâng cao được chọn.
- CRUD, tìm kiếm/lọc, sắp xếp, phân trang, transaction và dashboard theo yêu cầu học phần.

### Ngoài phạm vi

- Microservices, hệ thống phân tán hoặc triển khai cloud phức tạp.
- Permission engine tổng quát có thể cấu hình tùy ý.
- Workflow engine tổng quát cho phép công ty tự thiết kế mọi quy trình.
- Hệ thống email queue phân tán, retry tự động phức tạp.
- Audit mọi thao tác nhỏ của người dùng.
- Lưu trữ file phân tán hoặc hệ thống quản lý tài liệu chuyên dụng.
- Tích hợp với các nền tảng tuyển dụng bên ngoài.

---

# 2. Người dùng và phân quyền

## 2.1. Vai trò toàn hệ thống

Vai trò toàn hệ thống được lưu riêng trong `user_roles`, không dùng một cột `role` duy nhất trong `users`.

| Vai trò | Quyền chính |
|---|---|
| `platform_admin` | Quản lý/giám sát tài khoản và công ty ở phạm vi toàn nền tảng |
| `candidate` | Quản lý hồ sơ ứng viên, CV, tìm việc, ứng tuyển và phản hồi offer |

Một tài khoản có thể có nhiều vai trò toàn hệ thống. Candidate vẫn có thể là nhân viên của công ty.

## 2.2. Vai trò trong công ty

Vai trò công ty được gắn với membership, không gắn trực tiếp vào `users`.

| Vai trò | Quyền chính |
|---|---|
| `company_admin` | Quản lý thông tin công ty, thành viên và vai trò |
| `recruiter` | Quản lý jobs, xử lý applications, tạo interview và offer |
| `interviewer` | Xem interview được phân công và gửi feedback |

**Thiết kế dữ liệu:** dùng `company_memberships` và `company_membership_roles`. Một membership có thể có nhiều vai trò; ví dụ một nhân viên vừa là Recruiter vừa là Interviewer. Đây là một bảng trung gian nhỏ, có ý nghĩa nghiệp vụ rõ ràng và tránh giới hạn một vai trò cho mỗi nhân viên.

Để giảm phạm vi, chức năng mời nhân sự bằng token/email riêng có thể triển khai sau. Phiên bản cốt lõi cho phép Company Admin thêm tài khoản đã tồn tại vào công ty và gán vai trò. Không cần xây dựng invitation workflow phức tạp ngay từ đầu.

## 2.3. Nguyên tắc phân quyền

Backend phải kiểm tra quyền theo thứ tự:

1. Người dùng đã đăng nhập (`requireAuth`).
2. Người dùng có vai trò phù hợp (`requireRole`) nếu endpoint yêu cầu.
3. Người dùng có membership đang hoạt động trong công ty tương ứng.
4. Membership có vai trò phù hợp với hành động.
5. Người dùng có quyền trên tài nguyên cụ thể: là chủ hồ sơ, thuộc công ty sở hữu dữ liệu hoặc được phân công vào interview.

Ẩn menu/nút trên frontend chỉ phục vụ trải nghiệm, không thay thế kiểm tra quyền backend.

**Phân biệt hai cơ chế:**
- Foreign key/composite foreign key bảo đảm các bản ghi liên kết đúng công ty.
- Middleware/service authorization xác định người đang gọi API có được phép truy cập hay không.

---

# 3. Quy trình nghiệp vụ chính

## 3.1. Luồng Candidate

1. Đăng ký/đăng nhập.
2. Tạo hoặc cập nhật hồ sơ cá nhân.
3. Tải lên hoặc thay CV hiện tại.
4. Tìm kiếm, lọc và xem tin tuyển dụng.
5. Nộp application cho job đang mở.
6. Theo dõi trạng thái và lịch sử xử lý.
7. Xem lịch phỏng vấn.
8. Xem offer và chấp nhận hoặc từ chối.

Candidate chỉ được truy cập hồ sơ, CV, application và offer của chính mình.

## 3.2. Luồng Company Admin

1. Quản lý thông tin công ty.
2. Thêm tài khoản đã đăng ký vào công ty.
3. Gán hoặc cập nhật vai trò công ty.
4. Khóa/ngừng membership khi nhân sự rời công ty.
5. Theo dõi dashboard của công ty.

Việc xóa membership không nên xóa lịch sử nghiệp vụ đã phát sinh. Nên chuyển membership sang trạng thái inactive/removed.

## 3.3. Luồng Recruiter

1. Tạo, cập nhật, đóng hoặc đăng tin tuyển dụng.
2. Xem danh sách application thuộc công ty.
3. Sàng lọc hồ sơ và cập nhật trạng thái.
4. Lên lịch interview và phân công interviewer.
5. Xem feedback.
6. Tạo, gửi và theo dõi offer.

## 3.4. Luồng Interviewer

1. Xem danh sách interview được phân công.
2. Xem thông tin cần thiết của application/candidate.
3. Gửi feedback cho interview được giao.
4. Xem lại feedback đã gửi và lịch phỏng vấn liên quan.

Interviewer không được gửi feedback cho interview mà mình không được phân công.

## 3.5. Luồng Platform Admin

- Quản lý tài khoản và công ty ở phạm vi nền tảng.
- Hỗ trợ xử lý trạng thái công ty/tài khoản khi cần.
- Xem thống kê tổng quan ở mức cơ bản.

Không xây dựng dashboard quản trị quá sâu hoặc các công cụ quản trị không phục vụ trực tiếp mục tiêu đồ án.

## 3.6. Trạng thái Application

Đề xuất giữ một lifecycle đơn giản:

`pending → reviewing → shortlisted → interviewing → offered → hired`

Các trạng thái kết thúc khác:
- `rejected`
- `withdrawn`

Quy tắc:
- Chỉ cho phép chuyển trạng thái theo luồng hợp lệ.
- Candidate có thể rút application khi chưa ở trạng thái kết thúc, theo quy tắc được chốt.
- Mỗi lần thay đổi trạng thái phải ghi vào `application_status_histories`.
- Khi offer được chấp nhận, application chuyển sang `hired`.
- Không cho phép sửa trực tiếp trạng thái bằng cách bỏ qua service nghiệp vụ.

## 3.7. Trạng thái Interview và Offer

Interview có thể dùng các trạng thái gọn như `scheduled`, `completed`, `cancelled`.

Offer có thể dùng:
- `draft`
- `sent`
- `accepted`
- `declined`
- `expired`
- `withdrawn`
- `superseded`

Cho phép nhiều offer theo thời gian để lưu lại các lần điều chỉnh đề nghị. Mỗi offer có `offer_number` hoặc `version_no`. Ở phạm vi đồ án, service phải bảo đảm:
- Mỗi application không có nhiều hơn một offer được chấp nhận.
- Không gửi offer mới khi đã có offer đang chờ phản hồi, trừ khi offer cũ được rút/đánh dấu thay thế.
- Khi Candidate chấp nhận, application chuyển `hired` và các offer còn lại được đóng phù hợp.

Không cần xây dựng cơ chế concurrency phức tạp. Dùng transaction và khóa application trong thao tác phản hồi offer là đủ để thể hiện tính nhất quán.

---

# 4. Danh sách module và mức độ ưu tiên

| Module | Mức độ | Chức năng tối thiểu | Có thể hoãn/giản lược |
|---|---|---|---|
| Authentication | **Core** | Register, login, logout phía client, `/me`, JWT | Không cần SSO hoặc refresh-token rotation phức tạp |
| Users & Global Roles | **Core** | Tài khoản, trạng thái, `platform_admin`/`candidate` | Không cần hệ thống quản lý quyền tổng quát |
| Companies | **Core** | Tạo/xem/cập nhật công ty, trạng thái công ty | Không cần hồ sơ doanh nghiệp nhiều cấp |
| Memberships & Roles | **Core** | Thêm thành viên, gán role, khóa membership | Invitation token/email đầy đủ là Optional |
| Candidate Profile | **Core** | Xem/cập nhật hồ sơ của chính mình | Không cần portfolio hoặc hồ sơ năng lực nâng cao |
| Resumes | **Core** | Upload/thay CV hiện tại, xem/tải CV của mình | Không cần parser CV hoặc lưu nhiều CV đang hoạt động |
| Job Categories & Skills | **Core** | CRUD category; quản lý danh mục skills và gắn skills cho job | Có thể seed skills, không cần module quản trị skills riêng |
| Jobs | **Core** | CRUD, publish/close, search/filter/sort/pagination | Không cần quy trình duyệt tin nhiều cấp |
| Applications | **Core** | Apply, xem, xử lý, rút hồ sơ theo quyền | Không cần scoring tự động |
| Application Status History | **Core** | Ghi và xem lịch sử chuyển trạng thái | Không cần workflow engine |
| Interviews | **Core** | Tạo, cập nhật, hủy lịch; xem lịch | Không cần đồng bộ Google/Outlook Calendar |
| Interview Participants | **Core** | Phân công interviewer, trạng thái tham gia | Không cần quản lý phòng họp/tài nguyên |
| Interview Feedback | **Core** | Gửi và xem feedback theo quyền | Không cần biểu mẫu đánh giá tùy biến |
| Offers | **Core** | Tạo, gửi, accept/decline, quản lý phiên bản đơn giản | Không cần ký điện tử hoặc sinh hợp đồng PDF |
| Dashboard | **Core** | Tổng job, application theo trạng thái, interview, offer | Không cần BI hoặc báo cáo tùy chỉnh |
| Email | **Advanced** | Email xác nhận application, lịch interview, offer; log kết quả | Không cần queue phân tán hoặc retry tự động phức tạp |
| Audit Logs | **Optional** | Có thể ghi nhận vài hành động quan trọng nếu còn thời gian | Không xây module audit tổng quát |

### 4.1. Các module nên gộp về mặt triển khai

- `Users & Global Roles` có thể nằm trong module `auth/users`.
- `Memberships & Roles` có thể là một module `companies` hoặc `memberships`.
- `Interview Participants` và `Interview Feedback` có thể triển khai trong cùng module `interviews`, nhưng vẫn giữ bảng dữ liệu riêng vì quan hệ nghiệp vụ khác nhau.
- `Application Status Histories` là phần của module `applications`, không cần module giao diện riêng.
- `Resumes` có thể là chức năng trong `candidate profile`, không cần module backend độc lập.
- `Email` là service dùng chung, được gọi từ các service nghiệp vụ sau khi thao tác database thành công.

**Lưu ý:** gộp module code không có nghĩa là gộp các bảng có trách nhiệm dữ liệu khác nhau.

---

# 5. Quy tắc nghiệp vụ quan trọng

1. Một email chỉ đại diện cho một tài khoản người dùng.
2. Một user có thể là Candidate và đồng thời là thành viên của nhiều công ty.
3. Một user chỉ có một membership trong cùng một company.
4. Một membership có thể có nhiều company roles.
5. Job thuộc về đúng một company.
6. Application liên kết một Candidate với một Job; company của application phải trùng company của job.
7. Một Candidate không được ứng tuyển trùng cùng một Job.
8. Application phải lưu snapshot CV tại thời điểm nộp; thay CV hiện tại không làm thay đổi CV của application cũ.
9. Chỉ Recruiter/Company Admin có quyền phù hợp mới được xử lý application thuộc công ty.
10. Interview thuộc về một application; candidate được xác định qua application, không thêm như một participant nội bộ.
11. Interview participant phải là membership của cùng company với interview.
12. Chỉ interviewer được phân công mới được gửi feedback.
13. Offer thuộc về application và company tương ứng.
14. Chỉ Candidate sở hữu application mới được phản hồi offer.
15. Chuyển trạng thái application phải ghi lịch sử.
16. Khi offer được chấp nhận, application chuyển `hired`.
17. Membership bị ngừng không được thực hiện thao tác mới, nhưng dữ liệu lịch sử vẫn được bảo toàn.

---

# 6. Mô hình dữ liệu đề xuất

Danh sách dưới đây là phạm vi bảng đề xuất cho đồ án. Tên cột/kiểu dữ liệu chi tiết sẽ được chốt trong ERD và migration. Tất cả bảng phải tuân thủ yêu cầu chung của học phần về `id`, `created_at`, `updated_at`, khóa ngoại và chỉ mục.

## 6.1. Bảng cốt lõi

| Bảng | Vai trò |
|---|---|
| `users` | Tài khoản và thông tin đăng nhập |
| `user_roles` | Vai trò toàn hệ thống |
| `companies` | Công ty tham gia nền tảng |
| `company_memberships` | Quan hệ user–company và trạng thái membership |
| `company_membership_roles` | Vai trò của membership trong công ty |
| `candidate_profiles` | Hồ sơ ứng viên |
| `resumes` | CV hiện tại của ứng viên |
| `job_categories` | Danh mục tin tuyển dụng |
| `skills` | Danh mục kỹ năng |
| `jobs` | Tin tuyển dụng |
| `job_skills` | Quan hệ nhiều-nhiều giữa job và skill |
| `applications` | Hồ sơ ứng tuyển |
| `application_status_histories` | Lịch sử trạng thái application |
| `interviews` | Lịch phỏng vấn |
| `interview_participants` | Nhân sự được phân công vào interview |
| `interview_feedback` | Đánh giá của participant |
| `offers` | Các offer gửi cho application |

## 6.2. Bảng hỗ trợ

| Bảng | Mục đích |
|---|---|
| `email_logs` | Ghi nhận email đã gửi hoặc gửi thất bại |

## 6.3. Bảng tùy chọn

| Bảng | Khi nào cần |
|---|---|
| `company_invitations` | Khi muốn triển khai quy trình mời nhân viên qua email có token hết hạn |
| `audit_logs` | Khi còn thời gian để ghi lại các hành động quản trị quan trọng |

Không cần tạo `email_templates` riêng trong phiên bản đầu; có thể quản lý một số nội dung email cố định trong code. Không cần bảng permission hoặc workflow cấu hình động.

## 6.4. Mô tả các quan hệ chính

- `users` 1–N `user_roles`.
- `users` 1–N `company_memberships`.
- `companies` 1–N `company_memberships`.
- `company_memberships` 1–N `company_membership_roles`.
- `users` 1–0..1 `candidate_profiles` (theo quy tắc một hồ sơ ứng viên trên mỗi user).
- `candidate_profiles` 1–0..1 `resumes` (một CV hiện tại).
- `companies` 1–N `jobs`.
- `job_categories` 1–N `jobs`.
- `jobs` N–N `skills` thông qua `job_skills`.
- `candidate_profiles` 1–N `applications`.
- `jobs` 1–N `applications`.
- `applications` 1–N `application_status_histories`.
- `applications` 1–N `interviews`.
- `interviews` 1–N `interview_participants`.
- `company_memberships` 1–N `interview_participants`.
- `interview_participants` 1–0..1 `interview_feedback`.
- `applications` 1–N `offers`.

## 6.5. Một số quyết định thiết kế cần giữ

### Tài khoản và vai trò

`users` chứa thông tin tài khoản như `id`, `name`, `email`, `password_hash`, `status`, timestamps. Không đặt một cột `role` duy nhất trong `users`.

`user_roles` chứa các vai trò toàn hệ thống như `platform_admin`, `candidate`, có unique (`user_id`, `role`).

### Company membership

`company_memberships` liên kết `user_id` và `company_id`, có unique (`company_id`, `user_id`). `company_membership_roles` lưu các role như `company_admin`, `recruiter`, `interviewer`.

Khi tạo dữ liệu do nhân viên công ty thực hiện, nên lưu `created_by_membership_id` để biết người tạo trong ngữ cảnh công ty. Không cần lưu đồng thời cả `created_by_user_id` nếu không có nhu cầu truy vấn cụ thể.

### Application và snapshot CV

`applications` cần lưu `company_id`, `job_id`, `candidate_profile_id`, `status`, thời điểm ứng tuyển và metadata snapshot CV:

- `resume_original_name`
- `resume_file_path`
- `resume_mime_type`
- `resume_file_size`

Có thể lưu `resume_id` nullable để truy vết CV nguồn, nhưng snapshot của application phải độc lập với bản CV hiện tại.

### Interview và feedback

`interview_participants` tham chiếu `company_membership_id`, không tham chiếu trực tiếp `user_id`. Candidate không được lưu như participant nội bộ vì đã được xác định qua `interview → application → candidate_profile`.

`interview_feedback` tham chiếu `interview_participant_id`; mỗi participant chỉ có một feedback cho một interview trong phiên bản cơ bản.

### Offer

Cho phép nhiều offer theo application bằng `offer_number`/`version_no`; unique (`application_id`, `offer_number`). Không đặt unique chỉ trên `application_id`.

## 6.6. Cô lập dữ liệu giữa các công ty

Các bảng thuộc phạm vi công ty nên có `company_id` khi cần lọc và kiểm soát tenant. Với các quan hệ quan trọng, có thể dùng composite foreign key, ví dụ:

- `jobs`: unique (`id`, `company_id`).
- `applications(job_id, company_id)` tham chiếu `jobs(id, company_id)`.
- `applications`: unique (`id`, `company_id`).
- `interviews(application_id, company_id)` tham chiếu `applications(id, company_id)`.
- `offers(application_id, company_id)` tham chiếu `applications(id, company_id)`.

Với người tạo/người tham gia, có thể dùng cặp (`membership_id`, `company_id`) để bảo đảm membership thuộc cùng công ty.

Không cần rải `company_id` vào mọi bảng nếu có thể suy ra an toàn qua quan hệ cha. Chỉ thêm khi cần bảo đảm tenant consistency hoặc hỗ trợ truy vấn rõ ràng.

**Composite FK không thay thế authorization.** Backend vẫn phải kiểm tra membership, vai trò, quyền sở hữu và assignment.

---

# 7. Kiến trúc hệ thống

## 7.1. Công nghệ bắt buộc

| Thành phần | Công nghệ |
|---|---|
| Frontend | React + Vite |
| Routing | React Router |
| HTTP client | Axios |
| Backend | Node.js + Express, JavaScript ESM |
| Database | MySQL 8+ |
| Database access | `mysql2`, SQL thuần, không ORM |
| Validation | Zod |
| Authentication | JWT + `bcryptjs` |

Có thể thêm thư viện khi thực sự cần và ghi rõ lý do trong README. Ví dụ: `multer` cho upload CV, thư viện gửi email phù hợp, `recharts` cho biểu đồ. Không tự ý đổi stack hoặc cấu trúc lõi của base.

## 7.2. Sơ đồ kiến trúc tổng thể

```mermaid
flowchart TB
    ACT[Candidate / Company Staff / Platform Admin]
    FE[React + Vite]
    AX[Axios API Client]
    MW[Express Middleware<br/>Auth / Role / Company Membership / Validation]
    RT[Routes]
    CT[Controllers]
    SV[Services<br/>Business Rules / Transactions]
    RP[Repositories<br/>mysql2 + Parameterized SQL]
    DB[(MySQL)]
    FS[(Private CV Storage)]
    EM[Email Provider]

    ACT --> FE
    FE --> AX
    AX --> MW
    MW --> RT
    RT --> CT
    CT --> SV
    SV --> RP
    RP --> DB
    SV --> FS
    SV --> EM
```

## 7.3. Backend

Giữ nguyên quy ước của base:

`routes → controller → service → repository` (+ Zod schema).

- **Routes:** khai báo endpoint và middleware.
- **Controller:** nhận request, gọi service, trả response.
- **Service:** xử lý nghiệp vụ, kiểm tra điều kiện và transaction.
- **Repository:** truy vấn MySQL bằng `mysql2` và placeholder `?`.
- **Schema:** validate `body`, `query`, `params` bằng Zod.

Không đặt SQL trong controller. Không lặp logic nghiệp vụ giữa các endpoint.

## 7.4. Frontend

- Gọi API qua `client/src/api/`, không gọi Axios rải rác trong component.
- Dùng Axios client có sẵn của base; giữ cơ chế token và xử lý `401`.
- Dùng `AuthContext` để quản lý phiên đăng nhập.
- Dùng React Router bảo vệ route cần đăng nhập.
- Tách pages, components và forms theo module.
- Danh sách chính dùng pagination phía server.
- Mỗi màn hình có loading, empty và error state.
- Form hiển thị lỗi validation từ server.
- Khóa nút submit khi đang gửi để tránh tạo bản ghi trùng do bấm nhiều lần.

## 7.5. Cấu trúc thư mục định hướng

Giữ cấu trúc base; mở rộng module theo nhu cầu thực tế:

```text
client/
  src/
    api/
    components/
    context/
    pages/
      auth/
      candidate/
      company/
      recruiter/
      interviewer/
      admin/

server/
  migrations/
  scripts/
  src/
    config/
    middlewares/
    modules/
      auth/
      users/
      companies/
      candidates/
      jobs/
      applications/
      interviews/
      offers/
      dashboard/
      email/
    app.js

docs/
  erd.png
  api.md
```

Không cần tách mỗi bảng thành một module độc lập. Ví dụ `interview_participants` và `interview_feedback` thuộc module `interviews`.

---

# 8. Middleware, phân quyền và bảo mật

## 8.1. Middleware bắt buộc theo requirement

- `requireAuth`: xác thực JWT (dùng lại base).
- `requireRole(...roles)`: middleware phân quyền theo vai trò, phải được gắn vào route.
- `validate`: kiểm tra dữ liệu bằng Zod.
- `errorHandler` và `notFound`: xử lý lỗi tập trung.

**Middleware tự viết thêm phục vụ đề tài:** `requireCompanyMembership` (hoặc middleware tương đương) kiểm tra user có membership đang hoạt động trong company được yêu cầu. Đây là lựa chọn phù hợp hơn việc lặp truy vấn kiểm tra membership trong từng controller.

Thứ tự middleware tham khảo:

```text
requireAuth
→ requireRole (nếu route cần role toàn hệ thống)
→ requireCompanyMembership
→ validate
→ controller
```

Quyền trên tài nguyên cụ thể, như Candidate sở hữu application hay Interviewer được phân công, có thể được kiểm tra trong middleware chuyên biệt hoặc service tùy route. Không lặp lại kiểm tra quyền rải rác trong controller.

## 8.2. Quy tắc bảo mật

- Mật khẩu hash bằng bcrypt.
- JWT có thời hạn; secret lấy từ `.env`.
- Mọi truy vấn SQL dùng placeholder `?`; không ghép dữ liệu người dùng vào câu SQL.
- Mọi `body`, `query`, `params` qua Zod.
- Không trả `password_hash` hoặc dữ liệu nội bộ không cần thiết.
- API nghiệp vụ yêu cầu đăng nhập, trừ endpoint công khai được xác định rõ.
- Trả `401` khi chưa đăng nhập/token sai hoặc hết hạn; `403` khi không đủ quyền.
- Không để lộ stack trace ở production.
- Không commit `.env`, password hoặc secret; chỉ commit `.env.example`.
- Không coi việc ẩn nút trên frontend là bảo mật.

## 8.3. Xử lý file CV

- Chỉ chấp nhận định dạng và dung lượng cho phép.
- Đổi tên file lưu trữ thành tên ngẫu nhiên.
- Lưu trong thư mục private, không nằm trong public web root.
- Database lưu metadata và đường dẫn nội bộ.
- Khi ứng tuyển, lưu snapshot metadata và file của CV hiện tại.
- Endpoint tải CV phải xác thực và kiểm tra quyền trước khi stream file.

Endpoint tham khảo: `GET /api/applications/:id/resume`.

Không cần xây hệ thống storage phân tán; lưu local private storage phù hợp với phạm vi đồ án.

---

# 9. Transaction và tính nhất quán nghiệp vụ

Chỉ tập trung transaction vào các nghiệp vụ thực sự có nhiều bước.

## 9.1. Nộp application

Trong một transaction:

1. Kiểm tra job còn mở.
2. Kiểm tra Candidate chưa ứng tuyển job này.
3. Lấy CV hiện tại và chuẩn bị snapshot.
4. Tạo application.
5. Tạo bản ghi lịch sử trạng thái ban đầu.
6. Commit; nếu có lỗi thì rollback.

## 9.2. Tạo interview và phân công

Trong một transaction:

1. Kiểm tra application thuộc đúng company và ở trạng thái hợp lệ.
2. Tạo interview.
3. Tạo các interview participants.
4. Cập nhật application và ghi status history nếu nghiệp vụ yêu cầu.
5. Commit; lỗi ở bất kỳ bước nào thì rollback.

## 9.3. Candidate phản hồi offer

Trong một transaction:

1. Kiểm tra Candidate là chủ application.
2. Kiểm tra offer còn ở trạng thái cho phép phản hồi.
3. Cập nhật offer.
4. Nếu accepted, cập nhật application sang `hired`, đóng các offer khác và ghi status history.
5. Commit hoặc rollback toàn bộ.

Không gọi email provider trong lúc transaction database đang mở. Sau khi commit thành công mới gửi email và ghi `email_logs`. Nếu email thất bại, dữ liệu nghiệp vụ vẫn phải được giữ nhất quán.

---

# 10. Email – tính năng nâng cao

Email là tính năng nâng cao được chọn để đáp ứng yêu cầu học phần.

Chỉ cần triển khai các sự kiện có ý nghĩa:

- Xác nhận đã nhận application.
- Thông báo lịch phỏng vấn.
- Thông báo offer được gửi.
- Thông báo kết quả phản hồi offer.

Có thể bổ sung email mời nhân viên nếu triển khai invitation.

Nguyên tắc:
- Cấu hình provider qua `.env`.
- Không hard-code API key hoặc SMTP password.
- Ghi trạng thái gửi thành công/thất bại vào `email_logs`.
- Email lỗi không được làm rollback nghiệp vụ đã commit.
- Có thể cho phép gửi lại thủ công; chưa cần queue/retry tự động phức tạp.

---

# 11. API và xử lý lỗi

Tất cả API dùng tiền tố `/api`, đặt tên theo tài nguyên và đúng HTTP method.

Nhóm endpoint định hướng:

| Nhóm | Endpoint ví dụ |
|---|---|
| Auth | `/api/auth/register`, `/api/auth/login`, `/api/auth/me` |
| Companies | `/api/companies`, `/api/companies/:companyId` |
| Memberships | `/api/companies/:companyId/memberships` |
| Candidate | `/api/candidate/profile`, `/api/candidate/resume` |
| Jobs | `/api/jobs`, `/api/jobs/:id` |
| Applications | `/api/applications`, `/api/applications/:id` |
| Interviews | `/api/applications/:applicationId/interviews` |
| Feedback | `/api/interviews/:interviewId/feedback` |
| Offers | `/api/applications/:applicationId/offers` |
| Dashboard | `/api/companies/:companyId/dashboard` |

Đây là endpoint tham khảo, không phải hợp đồng API cuối cùng. Quyền, body và response phải được mô tả trong `docs/api.md`.

Lỗi trả theo format base:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Dữ liệu không hợp lệ",
    "details": {}
  }
}
```

Các mã thường dùng: `400`, `401`, `403`, `404`, `409`, `500`.

Với danh sách chính:
- Có `page`, `limit`.
- Có search hoặc filter phù hợp.
- Có sort theo whitelist cột được hỗ trợ.
- Không nối trực tiếp tên cột do client gửi vào SQL.

---

# 12. Dashboard

Dashboard phục vụ Company Admin/Recruiter và Platform Admin ở phạm vi tương ứng.

Các chỉ số nên có:

1. Tổng số job đang mở.
2. Tổng số application.
3. Application theo trạng thái.
4. Số application mới trong khoảng thời gian.
5. Số interview sắp diễn ra hoặc đã hoàn thành.
6. Số offer đã gửi và số offer được chấp nhận.
7. Tỷ lệ chấp nhận offer.

Chỉ bổ sung tỷ lệ chuyển đổi giữa các giai đoạn nếu dữ liệu và định nghĩa tính toán rõ ràng. Không cần xây dựng BI hoặc bộ lọc báo cáo tùy chỉnh.

---

# 13. Giao diện và trải nghiệm

- Responsive cơ bản trên desktop và mobile.
- Menu và route hiển thị theo vai trò.
- Company Staff có thể chọn công ty đang thao tác nếu thuộc nhiều công ty.
- Bảng danh sách có phân trang, tìm kiếm/lọc và sắp xếp.
- Mọi màn hình có loading, empty, error state.
- Form có validate và hiển thị lỗi từ server.
- Khóa nút submit khi request đang xử lý.
- Thông báo thành công/thất bại rõ ràng.
- Xác nhận trước thao tác xóa, hủy hoặc thay đổi khó hoàn tác.
- Không tải toàn bộ bảng lớn về frontend để phân trang phía client.

---

# 14. Kiểm thử và tiêu chí nghiệm thu

## 14.1. Kiểm thử quyền

- Không có token → `401`.
- Token sai/hết hạn → `401`.
- Có token nhưng sai vai trò → `403`.
- User A không truy cập application/profile của User B.
- Company A không truy cập jobs/applications của Company B.
- Interviewer không được phân công không thể gửi feedback.
- Candidate không thể phản hồi offer của người khác.

## 14.2. Kiểm thử nghiệp vụ và transaction

- Ứng tuyển trùng không tạo application thứ hai.
- Job đã đóng không nhận application mới.
- Lỗi khi tạo application/history phải rollback.
- Lỗi khi tạo interview/participants phải rollback.
- Chỉ một offer được accepted cho một application.
- Candidate không thể phản hồi offer đã hết hạn/đã đóng.

## 14.3. Kiểm thử giao diện và vận hành

- `npm run build` thành công.
- Không có lỗi console trong luồng chính.
- Không có lỗi `500` khi thao tác đúng.
- Nút submit có trạng thái loading và khóa khi gửi.
- Seed đủ dữ liệu để demo lặp lại.
- Clone mới và làm theo README có thể chạy dự án.

---

# 15. Kịch bản demo

## 15.1. Kịch bản chính

1. Đăng nhập Candidate.
2. Cập nhật profile và upload CV.
3. Tìm job và nộp application.
4. Kiểm tra application cùng snapshot CV và status history.
5. Đăng nhập Recruiter của công ty sở hữu job.
6. Xem hồ sơ và chuyển trạng thái.
7. Tạo interview, phân công Interviewer.
8. Đăng nhập Interviewer, xem lịch và gửi feedback.
9. Recruiter xem feedback, tạo và gửi offer.
10. Candidate xem và chấp nhận offer.
11. Kiểm tra application chuyển `hired`, lịch sử được ghi và email log được tạo.

## 15.2. Ít nhất ba tình huống lỗi cần trình diễn

1. Candidate ứng tuyển trùng hoặc ứng tuyển job đã đóng.
2. User thuộc Company A cố truy cập application/job của Company B.
3. Interviewer không được phân công cố gửi feedback.
4. Có thể bổ sung: Candidate cố phản hồi offer của người khác hoặc offer đã hết hạn.

Các tình huống phải trả lỗi có kiểm soát, không làm dữ liệu dở dang hoặc khiến giao diện trắng trang.

---

# 16. Migration, seed và tài liệu bàn giao

## 16.1. Migration và database

- Dùng MySQL 8+ và `mysql2`, SQL thuần.
- Mọi thay đổi schema đi qua migration `server/migrations/00N_*.sql`.
- Không sửa migration đã chạy; tạo migration mới.
- Tên bảng/cột `snake_case`.
- Thiết kế đạt tối thiểu 3NF.
- Mọi bảng có `id`, `created_at`, `updated_at` theo requirement.
- Foreign key có index.
- Có ERD tại `docs/erd.png`.

## 16.2. Seed

Seed phải chạy lại không lỗi và có đủ dữ liệu demo:

- Platform Admin.
- Candidate.
- Ít nhất hai công ty để kiểm tra tenant isolation.
- Company Admin, Recruiter, Interviewer.
- Jobs ở các trạng thái khác nhau.
- Applications ở nhiều trạng thái.
- Interviews, participants, feedback.
- Offers ở các trạng thái khác nhau.

Tài khoản demo và mật khẩu demo phải được ghi trong README; chỉ dùng trong môi trường học tập.

## 16.3. Tài liệu phải nộp

- `README.md`: giới thiệu, tính năng chính, kịch bản demo, công nghệ thêm, cách cài/chạy và tài khoản demo.
- `docs/erd.png`: ERD khớp database.
- `docs/api.md`: method, endpoint, quyền, body mẫu, response mẫu và middleware.
- `.env.example`: đủ tên biến, không chứa secret thật.
- Mã nguồn chạy được theo README trên máy sạch.

## 16.4. Môi trường và lệnh chạy theo base

Yêu cầu môi trường của base: Node.js 20+, MySQL 8+ đang chạy local và một database rỗng đã được tạo.

```bash
npm install
# Sao chép server/.env.example thành server/.env rồi cấu hình DB và JWT_SECRET
npm run migrate
npm run seed
npm run dev
```

Theo base:
- Frontend: `http://localhost:5173`
- Backend: `http://localhost:4000`
- Health check: `http://localhost:4000/api/health`

Giữ nguyên cơ chế migration, seed, config, middleware, `AuthContext` và Axios client của base; chỉ sửa khi có lý do và ghi rõ trong README.

---

# 17. Kế hoạch triển khai

| Giai đoạn | Nội dung | Ưu tiên |
|---|---|---|
| 1. Nền tảng | Chạy base, auth, users, global roles, companies, memberships, middleware | Core |
| 2. Candidate & Jobs | Profile, CV, categories, skills, jobs, search/filter/sort/pagination | Core |
| 3. Applications | Apply, snapshot CV, status lifecycle, history, transaction | Core – trọng tâm |
| 4. Interviews | Lịch phỏng vấn, participants, feedback, transaction | Core – trọng tâm |
| 5. Offers | Tạo/gửi/accept/decline offer, cập nhật application | Core – trọng tâm |
| 6. Dashboard & Email | Thống kê và email sự kiện | Dashboard Core, Email Advanced |
| 7. Hoàn thiện | Kiểm thử quyền, seed, ERD, API docs, README, demo | Bắt buộc |

**Nguyên tắc triển khai:** hoàn thành luồng tuyển dụng đầu-cuối trước; sau đó mới làm đẹp dashboard, invitation và audit. Không làm nhiều màn hình CRUD rời rạc trong khi luồng chính chưa chạy.

---

# 18. Đối chiếu yêu cầu học phần

| Yêu cầu trong `requirement.md` | Cách RMS đáp ứng |
|---|---|
| Ít nhất 2 nhóm người dùng | Candidate, Company Staff, Platform Admin |
| Ít nhất 4 bảng nghiệp vụ | RMS có nhiều bảng nghiệp vụ liên quan trực tiếp |
| Ít nhất 1 quan hệ N–N | Jobs–Skills qua `job_skills`; Users–Companies qua memberships |
| Ít nhất 3 module CRUD | Jobs, Job Categories, Companies/Candidate Profiles (chốt phạm vi CRUD cụ thể trong API) |
| Pagination, search/filter, sort | Jobs, Applications, Members và các danh sách chính |
| Transaction nhiều bước | Apply, schedule interview, accept offer |
| Dashboard aggregation | Thống kê jobs, applications, interviews, offers |
| Tính năng nâng cao | Email notifications |
| Authentication/authorization/middleware | JWT, bcrypt, `requireRole`, middleware kiểm tra company membership |
| ERD, migration, seed | `docs/erd.png`, migration SQL, seed idempotent |
| API docs | `docs/api.md` |
| Demo luồng chính và tình huống lỗi | Candidate → Recruiter → Interviewer → Offer; tối thiểu 3 tình huống lỗi |

**Ba module CRUD nên chốt để đáp ứng requirement:**

1. `companies` – Platform Admin tạo/xem/cập nhật/ngừng hoạt động công ty.
2. `job_categories` – Platform Admin tạo/xem/cập nhật/xóa danh mục khi chưa được sử dụng.
3. `jobs` – Recruiter tạo/xem/cập nhật/đóng hoặc xóa tin theo điều kiện nghiệp vụ.

Với `companies` và `jobs`, thao tác delete có thể được triển khai dưới dạng soft delete/deactivate để không phá vỡ dữ liệu lịch sử. Cần mô tả rõ hành vi này trong API docs. Với application/interview/offer, không xóa vật lý tùy tiện; dùng trạng thái rút/hủy/đóng thay cho delete.

---

# 19. Những nội dung cần xác nhận với giảng viên

Các điểm dưới đây chưa được quy định đầy đủ trong requirement chung:

1. Giảng viên có chấp nhận mô hình nhiều vai trò trong một company membership hay muốn mỗi nhân viên chỉ có một role?
2. Công ty có thể tự đăng ký hay chỉ Platform Admin tạo công ty?
3. Company Admin thêm tài khoản đã tồn tại có đủ cho phạm vi bài tập lớn, hay bắt buộc phải có invitation qua email?
4. Có cần cho Candidate rút application sau khi Recruiter bắt đầu xử lý không?
5. Có cần giữ nhiều phiên bản offer hay chỉ một offer cho mỗi application?
6. Thư viện/provider email nào được phép sử dụng và có yêu cầu email thực tế hay chỉ cần log/mock trong demo?
7. Quy định cụ thể về dung lượng và định dạng CV.
8. Yêu cầu CRUD được đánh giá theo module nghiệp vụ hay theo từng nhóm API/bảng?

Không tự suy đoán các tiêu chí chấm điểm ngoài tài liệu học phần. Khi có câu trả lời, cập nhật ERD, API docs và migration tương ứng.

---

# 20. Kết luận định hướng

RMS nên được đánh giá bằng khả năng giải quyết trọn vẹn quy trình tuyển dụng đa công ty, không phải số lượng module.

Các phần cần đầu tư nhiều nhất:

1. **Mô hình dữ liệu:** quan hệ Company–Membership–Role, Job–Application–Candidate, Interview–Participant–Feedback và Application–Offer.
2. **Luồng nghiệp vụ:** ứng tuyển, chuyển trạng thái, phỏng vấn, feedback và offer phải nối liền.
3. **Phân quyền:** kiểm tra backend theo vai trò, company membership, ownership và assignment.
4. **Tính nhất quán:** transaction và lịch sử trạng thái phải hoạt động đúng.
5. **Chất lượng demo:** luồng chính chạy lặp lại, có dữ liệu seed và ít nhất ba tình huống lỗi.
6. **Tài liệu:** ERD, API docs và README phải khớp với code.

**Định hướng cuối cùng:** chất lượng và tính hoàn chỉnh của luồng tuyển dụng quan trọng hơn việc mở rộng invitation, audit hoặc các chức năng quản trị phụ. Giữ kiến trúc theo base, triển khai từng module vừa đủ và chỉ mở rộng khi luồng cốt lõi đã ổn định.
