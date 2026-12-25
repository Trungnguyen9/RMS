import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { pool, execute } from '../src/config/db.js';

let server;
let baseUrl;

async function api(path, { method = 'GET', token, body, formData } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (formData) {
    payload = formData;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${baseUrl}${path}`, { method, headers, body: payload });
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const data = await res.json();
    return { status: res.status, data, contentType };
  }
  const buf = Buffer.from(await res.arrayBuffer());
  return { status: res.status, data: buf, contentType };
}

async function loginAs(email, password = 'Demo@12345') {
  const res = await api('/api/auth/login', { method: 'POST', body: { email, password } });
  assert.equal(res.status, 200, `Login failed for ${email}`);
  return res.data;
}

describe('Phase 4A — Companies, Catalog, Candidate Profile/CV, Jobs', () => {
  before(async () => {
    await new Promise((resolve) => {
      server = createApp().listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise((resolve) => server?.close(resolve));
    await pool.end();
  });

  it('Companies CRUD: platform_admin can create, list, update, deactivate; candidate gets 403', async () => {
    const admin = await loginAs('admin@rms.local');
    const cand = await loginAs('candidate1@rms.local');

    const denied = await api('/api/companies', { token: cand.token });
    assert.equal(denied.status, 403);

    const slug = `test-co-${Date.now()}`;
    let createdId;
    try {
      const created = await api('/api/companies', {
        method: 'POST',
        token: admin.token,
        body: { name: 'Test Company 4A', slug, location: 'Da Nang' },
      });
      assert.equal(created.status, 201);
      createdId = created.data.id;

      const list = await api(`/api/companies?search=${slug}&sortBy=name&sortOrder=asc`, { token: admin.token });
      assert.equal(list.status, 200);
      assert.equal(list.data.total, 1);

      const updated = await api(`/api/companies/${createdId}`, {
        method: 'PATCH',
        token: admin.token,
        body: { industry: 'EdTech' },
      });
      assert.equal(updated.status, 200);
      assert.equal(updated.data.industry, 'EdTech');

      const deactivated = await api(`/api/companies/${createdId}`, {
        method: 'DELETE',
        token: admin.token,
      });
      assert.equal(deactivated.status, 200);
      assert.equal(deactivated.data.status, 'inactive');
    } finally {
      if (createdId) await execute('DELETE FROM companies WHERE id = ?', [createdId]);
    }
  });

  it('Memberships: company_admin manages members; cross-company access returns 403', async () => {
    const adminA = await loginAs('company.a@rms.local');
    const recruiterB = await loginAs('recruiter.b@rms.local');
    const techNovaId = adminA.user.memberships[0].company_id;
    const finCloudId = recruiterB.user.memberships[0].company_id;

    // Cross-tenant denied
    const cross = await api(`/api/companies/${finCloudId}/memberships`, { token: adminA.token });
    assert.equal(cross.status, 403);

    // Add candidate2 as interviewer in TechNova, update to inactive, then clean up
    let membershipId;
    try {
      const added = await api(`/api/companies/${techNovaId}/memberships`, {
        method: 'POST',
        token: adminA.token,
        body: { email: 'candidate2@rms.local', roles: ['interviewer', 'recruiter'] },
      });
      assert.equal(added.status, 201);
      membershipId = added.data.id;
      assert.deepEqual(added.data.roles.sort(), ['interviewer', 'recruiter']);

      const updated = await api(`/api/companies/${techNovaId}/memberships/${membershipId}`, {
        method: 'PATCH',
        token: adminA.token,
        body: { status: 'inactive', roles: ['interviewer'] },
      });
      assert.equal(updated.status, 200);
      assert.equal(updated.data.status, 'inactive');
      assert.deepEqual(updated.data.roles, ['interviewer']);
    } finally {
      if (membershipId) await execute('DELETE FROM company_memberships WHERE id = ?', [membershipId]);
    }
  });

  it('Job Categories CRUD: public list, admin create/update/delete, blocks delete if in use (409)', async () => {
    const admin = await loginAs('admin@rms.local');
    const pubList = await api('/api/job-categories?page=1&limit=10');
    assert.equal(pubList.status, 200);
    assert.ok(pubList.data.total >= 5);

    // Category 1 is used by seeded jobs -> 409
    const inUse = await api('/api/job-categories/1', { method: 'DELETE', token: admin.token });
    assert.equal(inUse.status, 409);

    const created = await api('/api/job-categories', {
      method: 'POST',
      token: admin.token,
      body: { name: `Temp Cat ${Date.now()}`, description: 'Temp' },
    });
    assert.equal(created.status, 201);

    const updated = await api(`/api/job-categories/${created.data.id}`, {
      method: 'PATCH',
      token: admin.token,
      body: { description: 'Updated Temp' },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.data.description, 'Updated Temp');

    const del = await api(`/api/job-categories/${created.data.id}`, { method: 'DELETE', token: admin.token });
    assert.equal(del.status, 204);
  });

  it('Candidate Profile & Private CV upload/download works and rejects non-candidate', async () => {
    const recruiter = await loginAs('recruiter.a@rms.local');
    const denied = await api('/api/candidate/profile', { token: recruiter.token });
    assert.equal(denied.status, 403);

    const cand = await loginAs('candidate2@rms.local');
    const profileRes = await api('/api/candidate/profile', {
      method: 'PUT',
      token: cand.token,
      body: {
        phone: '0912345678',
        headline: 'Senior Node.js Backend Engineer',
        years_of_experience: 4,
        location: 'Ha Noi',
      },
    });
    assert.equal(profileRes.status, 200);
    assert.equal(profileRes.data.profile.headline, 'Senior Node.js Backend Engineer');

    // Download existing seeded CV
    const dl = await api('/api/candidate/resume/download', { token: cand.token });
    assert.equal(dl.status, 200);
    assert.ok(dl.data.toString('utf8').startsWith('%PDF-1.4'));

    // Reject invalid file type (.txt)
    const badForm = new FormData();
    badForm.append('resume', new Blob(['plain text'], { type: 'text/plain' }), 'notes.txt');
    const badUpload = await api('/api/candidate/resume', { method: 'POST', token: cand.token, formData: badForm });
    assert.equal(badUpload.status, 400);
    assert.equal(badUpload.data.error.code, 'INVALID_FILE_TYPE');
  });

  it('Jobs: public browsing returns only open jobs; company CRUD with skills & tenant isolation', async () => {
    // Public browsing without token
    const pub = await api('/api/jobs?page=1&limit=10&sortBy=salary_max&sortOrder=desc');
    assert.equal(pub.status, 200);
    assert.ok(pub.data.data.length >= 3);
    assert.ok(pub.data.data.every((j) => j.status === 'open'));

    const recruiterA = await loginAs('recruiter.a@rms.local');
    const recruiterB = await loginAs('recruiter.b@rms.local');
    const techNovaId = recruiterA.user.memberships[0].company_id;
    const finCloudId = recruiterB.user.memberships[0].company_id;

    // Cross-company job create denied
    const crossCreate = await api(`/api/companies/${finCloudId}/jobs`, {
      method: 'POST',
      token: recruiterA.token,
      body: { category_id: 1, title: 'Illegal Job', description: 'Should fail tenant isolation' },
    });
    assert.equal(crossCreate.status, 403);

    // Company A creates job with skills, updates to open, then deletes (hard delete since 0 applications)
    const created = await api(`/api/companies/${techNovaId}/jobs`, {
      method: 'POST',
      token: recruiterA.token,
      body: {
        category_id: 1,
        title: 'TDD Backend Job',
        description: 'Build reliable APIs with raw MySQL and Express.',
        location: 'Ho Chi Minh City',
        work_mode: 'remote',
        salary_min: 20000000,
        salary_max: 30000000,
        status: 'draft',
        skill_ids: [1, 2],
      },
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.skills.length, 2);

    // Draft job must NOT appear on public GET /api/jobs/:id
    const draftPublic = await api(`/api/jobs/${created.data.id}`);
    assert.equal(draftPublic.status, 404);

    const opened = await api(`/api/companies/${techNovaId}/jobs/${created.data.id}`, {
      method: 'PATCH',
      token: recruiterA.token,
      body: { status: 'open', skill_ids: [1, 2, 3] },
    });
    assert.equal(opened.status, 200);
    assert.equal(opened.data.status, 'open');
    assert.equal(opened.data.skills.length, 3);

    const openPublic = await api(`/api/jobs/${created.data.id}`);
    assert.equal(openPublic.status, 200);
    assert.equal(openPublic.data.id, created.data.id);

    const deleted = await api(`/api/companies/${techNovaId}/jobs/${created.data.id}`, {
      method: 'DELETE',
      token: recruiterA.token,
    });
    assert.equal(deleted.status, 204);
  });
});
