import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createApp } from '../src/app.js';
import { pool, execute } from '../src/config/db.js';
import { requireAuth } from '../src/middlewares/auth.js';
import { requireRole } from '../src/middlewares/requireRole.js';
import { requireCompanyMembership } from '../src/middlewares/requireCompanyMembership.js';
import { errorHandler } from '../src/middlewares/errorHandler.js';
import { buildSortClause, slugify } from '../src/utils/queryHelpers.js';

let server;
let baseUrl;

async function api(path, { method = 'GET', token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, data: text ? JSON.parse(text) : null };
}

async function loginAs(email, password = 'Demo@12345') {
  const res = await api('/api/auth/login', { method: 'POST', body: { email, password } });
  assert.equal(res.status, 200, `Login failed for ${email}: ${JSON.stringify(res.data)}`);
  return res.data;
}

describe('Phase 3 — Backend Foundation', () => {
  before(async () => {
    const app = createApp();
    // Mount lightweight test-only routes to verify requireRole and requireCompanyMembership directly
    const probe = express.Router();
    probe.get('/admin-only', requireAuth, requireRole('platform_admin'), (req, res) => {
      res.json({ ok: true, user: req.user });
    });
    probe.get(
      '/companies/:companyId/recruiter-only',
      requireAuth,
      requireCompanyMembership('recruiter'),
      (req, res) => {
        res.json({ ok: true, membership: req.membership });
      },
    );
    // Insert probe routes before 404/errorHandler by creating a small wrapper app
    const testApp = express();
    testApp.use('/__probe', probe);
    testApp.use(app);
    testApp.use(errorHandler);

    await new Promise((resolve) => {
      server = testApp.listen(0, '127.0.0.1', () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise((resolve) => server?.close(resolve));
    await pool.end();
  });

  it('GET /api/health returns 200 ok', async () => {
    const res = await api('/api/health');
    assert.equal(res.status, 200);
    assert.deepEqual(res.data, { status: 'ok', db: true });
  });

  it('POST /api/auth/register assigns default candidate role atomically', async () => {
    const testEmail = `tdd_reg_${Date.now()}@rms.local`;
    let userId;
    try {
      const res = await api('/api/auth/register', {
        method: 'POST',
        body: { email: testEmail, password: 'Password@123', name: 'TDD Candidate' },
      });
      assert.equal(res.status, 201);
      assert.ok(res.data.token);
      assert.deepEqual(res.data.user.roles, ['candidate']);
      assert.deepEqual(res.data.user.memberships, []);
      assert.equal(res.data.user.status, 'active');
      userId = res.data.user.id;
    } finally {
      if (userId) {
        await execute('DELETE FROM user_roles WHERE user_id = ?', [userId]);
        await execute('DELETE FROM users WHERE id = ?', [userId]);
      }
    }
  });

  it('POST /api/auth/login returns global roles and multi-company memberships', async () => {
    const data = await loginAs('multi@rms.local');
    assert.ok(data.token);
    assert.deepEqual(data.user.roles, ['candidate']);
    assert.equal(data.user.memberships.length, 2);
    const techNova = data.user.memberships.find((m) => m.company_slug === 'technova-solutions');
    const finCloud = data.user.memberships.find((m) => m.company_slug === 'fincloud-vietnam');
    assert.ok(techNova && techNova.roles.includes('recruiter'));
    assert.ok(finCloud && finCloud.roles.includes('interviewer'));
  });

  it('GET /api/auth/me enforces 401 on missing/invalid token and returns roles on valid token', async () => {
    const noToken = await api('/api/auth/me');
    assert.equal(noToken.status, 401);

    const badToken = await api('/api/auth/me', { token: 'invalid.jwt.token' });
    assert.equal(badToken.status, 401);

    const { token } = await loginAs('admin@rms.local');
    const ok = await api('/api/auth/me', { token });
    assert.equal(ok.status, 200);
    assert.deepEqual(ok.data.user.roles, ['platform_admin']);
  });

  it('requireRole allows platform_admin and rejects candidate with 403', async () => {
    const admin = await loginAs('admin@rms.local');
    const cand = await loginAs('candidate1@rms.local');

    const ok = await api('/__probe/admin-only', { token: admin.token });
    assert.equal(ok.status, 200);

    const denied = await api('/__probe/admin-only', { token: cand.token });
    assert.equal(denied.status, 403);
    assert.equal(denied.data.error.code, 'FORBIDDEN');
  });

  it('requireCompanyMembership enforces tenant isolation and company role checks', async () => {
    const recruiterA = await loginAs('recruiter.a@rms.local');
    const interviewerA = await loginAs('interviewer.a@rms.local');
    const techNovaId = recruiterA.user.memberships[0].company_id;
    const recruiterB = await loginAs('recruiter.b@rms.local');
    const finCloudId = recruiterB.user.memberships[0].company_id;

    // Recruiter A on Company A -> 200
    const ok = await api(`/__probe/companies/${techNovaId}/recruiter-only`, { token: recruiterA.token });
    assert.equal(ok.status, 200);
    assert.equal(ok.data.membership.companyId, techNovaId);
    assert.ok(ok.data.membership.roles.includes('recruiter'));

    // Recruiter A on Company B -> 403 tenant isolation
    const crossTenant = await api(`/__probe/companies/${finCloudId}/recruiter-only`, { token: recruiterA.token });
    assert.equal(crossTenant.status, 403);

    // Interviewer A on Company A when recruiter is required -> 403
    const wrongRole = await api(`/__probe/companies/${techNovaId}/recruiter-only`, { token: interviewerA.token });
    assert.equal(wrongRole.status, 403);
  });

  it('queryHelpers buildSortClause uses strict whitelist and slugify normalizes text', () => {
    const map = { created_at: 'j.created_at', title: 'j.title' };
    assert.equal(buildSortClause('title', 'asc', map, 'j.created_at DESC'), 'j.title ASC, j.id DESC');
    assert.equal(
      buildSortClause('id; DROP TABLE users;--', 'desc', map, 'j.created_at DESC'),
      'j.created_at DESC',
    );
    assert.equal(slugify('Lập trình viên Backend Node.js!'), 'lap-trinh-vien-backend-nodejs');
  });
});
