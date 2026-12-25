import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const STORAGE_ROOT = path.resolve(here, '../storage/resumes');
const CURRENT_DIR = path.join(STORAGE_ROOT, 'current');
const SNAPSHOT_DIR = path.join(STORAGE_ROOT, 'snapshots');

const DEMO_PASSWORD = 'Demo@12345';

// Minimal valid PDF payload for seeded CV files so authorized download works out of the box.
function createSamplePdfBuffer(title) {
  const safe = title.replace(/[()\\]/g, '');
  const content = `%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj
4 0 obj << /Length ${safe.length + 42} >> stream
BT /F1 18 Tf 72 720 Td (${safe}) Tj ET
endstream endobj
5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj
xref
0 6
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
0000000241 00000 n 
0000000338 00000 n 
trailer << /Size 6 /Root 1 0 R >>
startxref
408
%%EOF
`;
  return Buffer.from(content, 'utf8');
}

async function ensureSampleFile(dir, filename, label) {
  await fs.mkdir(dir, { recursive: true });
  const fullPath = path.join(dir, filename);
  const buf = createSamplePdfBuffer(label);
  await fs.writeFile(fullPath, buf);
  return { fullPath, size: buf.length };
}

async function upsertUser(pool, { email, name, passwordHash, status = 'active' }) {
  const [rows] = await pool.query('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
  if (rows.length > 0) return rows[0].id;
  const [res] = await pool.query(
    'INSERT INTO users (email, password_hash, name, status) VALUES (?, ?, ?, ?)',
    [email, passwordHash, name, status],
  );
  return res.insertId;
}

async function ensureUserRole(pool, userId, role) {
  await pool.query('INSERT IGNORE INTO user_roles (user_id, role) VALUES (?, ?)', [userId, role]);
}

async function upsertCompany(pool, { name, slug, description, website, industry, location, status = 'active' }) {
  const [rows] = await pool.query('SELECT id FROM companies WHERE slug = ? LIMIT 1', [slug]);
  if (rows.length > 0) return rows[0].id;
  const [res] = await pool.query(
    `INSERT INTO companies (name, slug, description, website, industry, location, status)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [name, slug, description, website, industry, location, status],
  );
  return res.insertId;
}

async function upsertMembership(pool, { companyId, userId, status = 'active', roles = [] }) {
  const [rows] = await pool.query(
    'SELECT id FROM company_memberships WHERE company_id = ? AND user_id = ? LIMIT 1',
    [companyId, userId],
  );
  let membershipId;
  if (rows.length > 0) {
    membershipId = rows[0].id;
  } else {
    const [res] = await pool.query(
      'INSERT INTO company_memberships (company_id, user_id, status) VALUES (?, ?, ?)',
      [companyId, userId, status],
    );
    membershipId = res.insertId;
  }
  for (const role of roles) {
    await pool.query(
      'INSERT IGNORE INTO company_membership_roles (company_membership_id, role) VALUES (?, ?)',
      [membershipId, role],
    );
  }
  return membershipId;
}

async function upsertCandidateProfile(pool, { userId, phone, headline, summary, yearsOfExperience, location }) {
  const [rows] = await pool.query('SELECT id FROM candidate_profiles WHERE user_id = ? LIMIT 1', [userId]);
  if (rows.length > 0) return rows[0].id;
  const [res] = await pool.query(
    `INSERT INTO candidate_profiles (user_id, phone, headline, summary, years_of_experience, location)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [userId, phone, headline, summary, yearsOfExperience, location],
  );
  return res.insertId;
}

async function upsertResume(pool, { candidateProfileId, originalName, storedName, relPath, size }) {
  const [rows] = await pool.query('SELECT id FROM resumes WHERE candidate_profile_id = ? LIMIT 1', [
    candidateProfileId,
  ]);
  if (rows.length > 0) return rows[0].id;
  const [res] = await pool.query(
    `INSERT INTO resumes (candidate_profile_id, original_name, stored_name, file_path, mime_type, file_size)
     VALUES (?, ?, ?, ?, 'application/pdf', ?)`,
    [candidateProfileId, originalName, storedName, relPath, size],
  );
  return res.insertId;
}

async function upsertCategory(pool, { name, slug, description }) {
  const [rows] = await pool.query('SELECT id FROM job_categories WHERE slug = ? LIMIT 1', [slug]);
  if (rows.length > 0) return rows[0].id;
  const [res] = await pool.query('INSERT INTO job_categories (name, slug, description) VALUES (?, ?, ?)', [
    name,
    slug,
    description,
  ]);
  return res.insertId;
}

async function upsertSkill(pool, { name, slug }) {
  const [rows] = await pool.query('SELECT id FROM skills WHERE slug = ? LIMIT 1', [slug]);
  if (rows.length > 0) return rows[0].id;
  const [res] = await pool.query('INSERT INTO skills (name, slug) VALUES (?, ?)', [name, slug]);
  return res.insertId;
}

async function upsertJob(pool, job, skillIds = []) {
  const [rows] = await pool.query('SELECT id FROM jobs WHERE company_id = ? AND slug = ? LIMIT 1', [
    job.companyId,
    job.slug,
  ]);
  let jobId;
  if (rows.length > 0) {
    jobId = rows[0].id;
  } else {
    const [res] = await pool.query(
      `INSERT INTO jobs (
        company_id, category_id, created_by_membership_id, title, slug, description, requirements,
        location, employment_type, work_mode, salary_min, salary_max, currency, status, published_at, closed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        job.companyId,
        job.categoryId,
        job.createdByMembershipId,
        job.title,
        job.slug,
        job.description,
        job.requirements,
        job.location,
        job.employmentType,
        job.workMode,
        job.salaryMin,
        job.salaryMax,
        job.currency ?? 'VND',
        job.status,
        job.publishedAt ?? null,
        job.closedAt ?? null,
      ],
    );
    jobId = res.insertId;
  }
  for (const skillId of skillIds) {
    await pool.query('INSERT IGNORE INTO job_skills (job_id, skill_id) VALUES (?, ?)', [jobId, skillId]);
  }
  return jobId;
}

let pool;
try {
  ({ pool } = await import('../src/config/db.js'));
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  // 1. Users & Global Roles
  const adminId = await upsertUser(pool, { email: 'admin@rms.local', name: 'Platform Admin', passwordHash });
  await ensureUserRole(pool, adminId, 'platform_admin');

  const companyAAdminId = await upsertUser(pool, { email: 'company.a@rms.local', name: 'Nguyen Admin TechNova', passwordHash });
  const recruiterAId = await upsertUser(pool, { email: 'recruiter.a@rms.local', name: 'Tran Recruiter TechNova', passwordHash });
  const interviewerA1Id = await upsertUser(pool, { email: 'interviewer.a@rms.local', name: 'Le TechLead TechNova', passwordHash });
  const interviewerA2Id = await upsertUser(pool, { email: 'interviewer.a2@rms.local', name: 'Pham SeniorDev TechNova', passwordHash });
  const staffBId = await upsertUser(pool, { email: 'recruiter.b@rms.local', name: 'Hoang HR FinCloud', passwordHash });

  const candidate1Id = await upsertUser(pool, { email: 'candidate1@rms.local', name: 'Vo Minh Anh', passwordHash });
  await ensureUserRole(pool, candidate1Id, 'candidate');

  const candidate2Id = await upsertUser(pool, { email: 'candidate2@rms.local', name: 'Dang Quoc Bao', passwordHash });
  await ensureUserRole(pool, candidate2Id, 'candidate');

  const multiUserId = await upsertUser(pool, { email: 'multi@rms.local', name: 'Bui Da Vai Tro', passwordHash });
  await ensureUserRole(pool, multiUserId, 'candidate');

  // 2. Companies
  const techNovaId = await upsertCompany(pool, {
    name: 'TechNova Solutions',
    slug: 'technova-solutions',
    description: 'Cong ty phat trien phan mem va nen tang web doanh nghiep.',
    website: 'https://technova.example.com',
    industry: 'Software Development',
    location: 'Ho Chi Minh City',
    status: 'active',
  });

  const finCloudId = await upsertCompany(pool, {
    name: 'FinCloud Vietnam',
    slug: 'fincloud-vietnam',
    description: 'Nen tang tai chinh so va thanh toan truc tuyen.',
    website: 'https://fincloud.example.com',
    industry: 'Fintech',
    location: 'Ha Noi',
    status: 'active',
  });

  await upsertCompany(pool, {
    name: 'Legacy Systems Corp',
    slug: 'legacy-systems-corp',
    description: 'Cong ty da ngung hoat dong (dung de test loc trang thai).',
    website: 'https://legacy.example.com',
    industry: 'IT Services',
    location: 'Da Nang',
    status: 'inactive',
  });

  // 3. Company Memberships & Company Roles
  await upsertMembership(pool, { companyId: techNovaId, userId: companyAAdminId, roles: ['company_admin'] });
  const recruiterAMembershipId = await upsertMembership(pool, { companyId: techNovaId, userId: recruiterAId, roles: ['recruiter'] });
  const interviewerA1MembershipId = await upsertMembership(pool, { companyId: techNovaId, userId: interviewerA1Id, roles: ['interviewer'] });
  await upsertMembership(pool, { companyId: techNovaId, userId: interviewerA2Id, roles: ['interviewer'] });
  const staffBMembershipId = await upsertMembership(pool, {
    companyId: finCloudId,
    userId: staffBId,
    roles: ['company_admin', 'recruiter', 'interviewer'],
  });
  await upsertMembership(pool, { companyId: techNovaId, userId: multiUserId, roles: ['recruiter'] });
  await upsertMembership(pool, { companyId: finCloudId, userId: multiUserId, roles: ['interviewer'] });

  // 4. Candidate Profiles & Resumes (with actual private PDF files)
  const cand1ProfileId = await upsertCandidateProfile(pool, {
    userId: candidate1Id,
    phone: '0901234567',
    headline: 'Junior Full-Stack Developer (Node.js / React)',
    summary: '2 nam kinh nghiem phat trien ung dung web voi React, Express va MySQL.',
    yearsOfExperience: 2,
    location: 'Ho Chi Minh City',
  });

  const cand2ProfileId = await upsertCandidateProfile(pool, {
    userId: candidate2Id,
    phone: '0912345678',
    headline: 'Backend Node.js Engineer',
    summary: '3 nam kinh nghiem xay dung REST API va toi uu truy van MySQL.',
    yearsOfExperience: 3,
    location: 'Ha Noi',
  });

  await upsertCandidateProfile(pool, {
    userId: multiUserId,
    phone: '0987654321',
    headline: 'Software Engineer & Technical Recruiter',
    summary: 'Tai khoan demo da vai tro (Candidate + Company Staff).',
    yearsOfExperience: 4,
    location: 'Ho Chi Minh City',
  });

  const cv1File = await ensureSampleFile(CURRENT_DIR, 'seed-candidate1-cv.pdf', 'Vo Minh Anh - Full-Stack CV');
  const cv2File = await ensureSampleFile(CURRENT_DIR, 'seed-candidate2-cv.pdf', 'Dang Quoc Bao - Backend CV');
  const snap1File = await ensureSampleFile(SNAPSHOT_DIR, 'seed-snap-cand1-job1.pdf', 'Vo Minh Anh - Snapshot CV');
  const snap2File = await ensureSampleFile(SNAPSHOT_DIR, 'seed-snap-cand2-job1.pdf', 'Dang Quoc Bao - Snapshot CV');

  const cand1ResumeId = await upsertResume(pool, {
    candidateProfileId: cand1ProfileId,
    originalName: 'VoMinhAnh_CV.pdf',
    storedName: 'seed-candidate1-cv.pdf',
    relPath: 'current/seed-candidate1-cv.pdf',
    size: cv1File.size,
  });

  const cand2ResumeId = await upsertResume(pool, {
    candidateProfileId: cand2ProfileId,
    originalName: 'DangQuocBao_CV.pdf',
    storedName: 'seed-candidate2-cv.pdf',
    relPath: 'current/seed-candidate2-cv.pdf',
    size: cv2File.size,
  });

  // 5. Job Categories & Skills
  const catBackendId = await upsertCategory(pool, {
    name: 'Backend Engineering',
    slug: 'backend-engineering',
    description: 'API, database, server-side systems',
  });
  const catFrontendId = await upsertCategory(pool, {
    name: 'Frontend Engineering',
    slug: 'frontend-engineering',
    description: 'React, SPA, web user interfaces',
  });
  const catFullstackId = await upsertCategory(pool, {
    name: 'Full-Stack Engineering',
    slug: 'full-stack-engineering',
    description: 'End-to-end web application engineering',
  });
  await upsertCategory(pool, {
    name: 'QA & Testing',
    slug: 'qa-testing',
    description: 'Manual and automated software testing',
  });
  await upsertCategory(pool, {
    name: 'DevOps & Cloud',
    slug: 'devops-cloud',
    description: 'CI/CD, infrastructure, deployment',
  });

  const skillNode = await upsertSkill(pool, { name: 'Node.js', slug: 'nodejs' });
  const skillExpress = await upsertSkill(pool, { name: 'Express', slug: 'express' });
  const skillReact = await upsertSkill(pool, { name: 'React', slug: 'react' });
  const skillMysql = await upsertSkill(pool, { name: 'MySQL', slug: 'mysql' });
  const skillJs = await upsertSkill(pool, { name: 'JavaScript', slug: 'javascript' });
  const skillRest = await upsertSkill(pool, { name: 'REST API', slug: 'rest-api' });
  await upsertSkill(pool, { name: 'Docker', slug: 'docker' });
  await upsertSkill(pool, { name: 'Git', slug: 'git' });

  // 6. Jobs (Open, Closed, Draft across 2 companies)
  const now = new Date();
  const jobBackendOpenId = await upsertJob(
    pool,
    {
      companyId: techNovaId,
      categoryId: catBackendId,
      createdByMembershipId: recruiterAMembershipId,
      title: 'Backend Node.js Developer',
      slug: 'backend-nodejs-developer',
      description: 'Phat trien he thong API Express + MySQL hieu nang cao cho khach hang doanh nghiep.',
      requirements: 'Thanh thao Node.js, MySQL, REST API, co kinh nghiem transaction va bao mat.',
      location: 'Ho Chi Minh City',
      employmentType: 'full_time',
      workMode: 'hybrid',
      salaryMin: 20000000,
      salaryMax: 32000000,
      status: 'open',
      publishedAt: now,
    },
    [skillNode, skillExpress, skillMysql, skillRest],
  );

  await upsertJob(
    pool,
    {
      companyId: techNovaId,
      categoryId: catFrontendId,
      createdByMembershipId: recruiterAMembershipId,
      title: 'Frontend React Developer',
      slug: 'frontend-react-developer',
      description: 'Xay dung giao dien quan tri hien dai voi React, Vite va REST API.',
      requirements: 'Thanh thao React, JavaScript ES6+, responsive UI.',
      location: 'Ho Chi Minh City',
      employmentType: 'full_time',
      workMode: 'remote',
      salaryMin: 18000000,
      salaryMax: 28000000,
      status: 'open',
      publishedAt: now,
    },
    [skillReact, skillJs],
  );

  await upsertJob(
    pool,
    {
      companyId: techNovaId,
      categoryId: catFullstackId,
      createdByMembershipId: recruiterAMembershipId,
      title: 'Full-Stack Engineer (Closed Demo)',
      slug: 'full-stack-engineer-closed',
      description: 'Vi tri da dong tuyen dung (dung de demo tinh huong loi apply job da dong).',
      requirements: 'Node.js, React, MySQL.',
      location: 'Ho Chi Minh City',
      employmentType: 'full_time',
      workMode: 'onsite',
      salaryMin: 22000000,
      salaryMax: 35000000,
      status: 'closed',
      publishedAt: now,
      closedAt: now,
    },
    [skillNode, skillReact, skillMysql],
  );

  await upsertJob(
    pool,
    {
      companyId: techNovaId,
      categoryId: catBackendId,
      createdByMembershipId: recruiterAMembershipId,
      title: 'Senior API Architect (Draft)',
      slug: 'senior-api-architect-draft',
      description: 'Tin nhap chua cong khai.',
      requirements: '5+ nam kinh nghiem.',
      location: 'Ho Chi Minh City',
      employmentType: 'full_time',
      workMode: 'hybrid',
      salaryMin: 40000000,
      salaryMax: 55000000,
      status: 'draft',
    },
    [skillNode, skillMysql],
  );

  const jobFinCloudOpenId = await upsertJob(
    pool,
    {
      companyId: finCloudId,
      categoryId: catFullstackId,
      createdByMembershipId: staffBMembershipId,
      title: 'Fintech Full-Stack Developer',
      slug: 'fintech-full-stack-developer',
      description: 'Phat trien san pham thanh toan so tai FinCloud Vietnam.',
      requirements: 'Node.js, React, MySQL, hieu ro bao mat giao dich.',
      location: 'Ha Noi',
      employmentType: 'full_time',
      workMode: 'hybrid',
      salaryMin: 25000000,
      salaryMax: 40000000,
      status: 'open',
      publishedAt: now,
    },
    [skillNode, skillReact, skillMysql, skillRest],
  );

  // 7. Seeded Application #1 (TechNova — Candidate 1 — status: interviewing + scheduled interview + feedback)
  const [app1Rows] = await pool.query(
    'SELECT id FROM applications WHERE job_id = ? AND candidate_profile_id = ? LIMIT 1',
    [jobBackendOpenId, cand1ProfileId],
  );
  let app1Id;
  if (app1Rows.length > 0) {
    app1Id = app1Rows[0].id;
  } else {
    const [res] = await pool.query(
      `INSERT INTO applications (
        company_id, job_id, candidate_profile_id, resume_id,
        resume_original_name, resume_file_path, resume_mime_type, resume_file_size,
        cover_letter, status
      ) VALUES (?, ?, ?, ?, ?, ?, 'application/pdf', ?, ?, 'offered')`,
      [
        techNovaId,
        jobBackendOpenId,
        cand1ProfileId,
        cand1ResumeId,
        'VoMinhAnh_CV.pdf',
        'snapshots/seed-snap-cand1-job1.pdf',
        snap1File.size,
        'Toi rat mong muon dong gop cho doi ngu Backend tai TechNova.',
      ],
    );
    app1Id = res.insertId;

    await pool.query(
      `INSERT INTO application_status_histories (application_id, from_status, to_status, changed_by_user_id, note)
       VALUES
         (?, NULL, 'pending', ?, 'Candidate submitted application'),
         (?, 'pending', 'reviewing', ?, 'Recruiter started screening'),
         (?, 'reviewing', 'interviewing', ?, 'Scheduled Technical Round 1'),
         (?, 'interviewing', 'offered', ?, 'Sent Offer #1 after positive feedback')`,
      [app1Id, candidate1Id, app1Id, recruiterAId, app1Id, recruiterAId, app1Id, recruiterAId],
    );

    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const [intRes] = await pool.query(
      `INSERT INTO interviews (
        company_id, application_id, scheduled_by_membership_id, round_number, title,
        scheduled_at, duration_minutes, mode, location_or_link, notes, status
      ) VALUES (?, ?, ?, 1, 'Technical Interview - Round 1', ?, 60, 'online', 'https://meet.example.com/technova-r1', 'Tap trung Node.js va SQL', 'completed')`,
      [techNovaId, app1Id, recruiterAMembershipId, tomorrow],
    );
    const interview1Id = intRes.insertId;

    const [partRes] = await pool.query(
      `INSERT INTO interview_participants (company_id, interview_id, company_membership_id, participant_role)
       VALUES (?, ?, ?, 'lead')`,
      [techNovaId, interview1Id, interviewerA1MembershipId],
    );

    await pool.query(
      `INSERT INTO interview_feedback (interview_participant_id, rating, recommendation, strengths, weaknesses, comments)
       VALUES (?, 5, 'strong_hire', 'Nam vung SQL, transaction va kien truc REST API', 'Can bo sung them kinh nghiem Docker', 'Ung vien rat phu hop voi vi tri.')`,
      [partRes.insertId],
    );

    const nextWeek = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const startDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    await pool.query(
      `INSERT INTO offers (
        company_id, application_id, created_by_membership_id, offer_number,
        salary_amount, currency, start_date, expires_at, benefits, notes, status, sent_at
      ) VALUES (?, ?, ?, 1, 26000000, 'VND', ?, ?, 'Bao hiem suc khoe, 14 ngay phep/nam, luong thang 13', 'Chao mung gia nhap TechNova', 'sent', NOW())`,
      [techNovaId, app1Id, recruiterAMembershipId, startDate, nextWeek],
    );

    await pool.query(
      `INSERT INTO email_logs (company_id, event_type, recipient_email, subject, related_entity_type, related_entity_id, status, provider_message_id, sent_at)
       VALUES
         (?, 'APPLICATION_RECEIVED', 'candidate1@rms.local', '[TechNova] Da nhan ho so ung tuyen', 'application', ?, 'sent', 'seed-msg-1', NOW()),
         (?, 'OFFER_SENT', 'candidate1@rms.local', '[TechNova] Thu moi nhan viec - Backend Node.js Developer', 'application', ?, 'sent', 'seed-msg-2', NOW())`,
      [techNovaId, app1Id, techNovaId, app1Id],
    );
  }

  // 8. Seeded Application #2 (FinCloud — Candidate 2 — status: pending, for cross-company & cross-candidate isolation tests)
  const [app2Rows] = await pool.query(
    'SELECT id FROM applications WHERE job_id = ? AND candidate_profile_id = ? LIMIT 1',
    [jobFinCloudOpenId, cand2ProfileId],
  );
  if (app2Rows.length === 0) {
    const [res2] = await pool.query(
      `INSERT INTO applications (
        company_id, job_id, candidate_profile_id, resume_id,
        resume_original_name, resume_file_path, resume_mime_type, resume_file_size,
        cover_letter, status
      ) VALUES (?, ?, ?, ?, ?, ?, 'application/pdf', ?, ?, 'pending')`,
      [
        finCloudId,
        jobFinCloudOpenId,
        cand2ProfileId,
        cand2ResumeId,
        'DangQuocBao_CV.pdf',
        'snapshots/seed-snap-cand2-job1.pdf',
        snap2File.size,
        'Ung tuyen vi tri Fintech Full-Stack tai FinCloud.',
      ],
    );
    await pool.query(
      `INSERT INTO application_status_histories (application_id, from_status, to_status, changed_by_user_id, note)
       VALUES (?, NULL, 'pending', ?, 'Candidate submitted application')`,
      [res2.insertId, candidate2Id],
    );
  }

  console.log('seed: hoan tat du lieu mau RMS (idempotent). Mat khau chung:', DEMO_PASSWORD);
} catch (err) {
  console.error(`[seed] that bai: ${err.message || err.code || String(err)}`);
  process.exitCode = 1;
} finally {
  await pool?.end();
}
