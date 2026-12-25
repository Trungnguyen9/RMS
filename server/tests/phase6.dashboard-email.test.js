import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { pool, query, execute } from '../src/config/db.js';
import { emailService } from '../src/modules/email/email.service.js';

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
  assert.equal(res.status, 200);
  return res.data;
}

describe('Phase 6 — Dashboard Aggregations & Post-Commit Email Notifications', () => {
  before(async () => {
    await new Promise((resolve) => {
      server = createApp().listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });
  });

  after(async () => {
    emailService._setTransporterForTest(null);
    await new Promise((resolve) => server?.close(resolve));
    await pool.end();
  });

  it('Company dashboard returns real SQL aggregations and blocks cross-company access (403)', async () => {
    const recruiterA = await loginAs('recruiter.a@rms.local');
    const recruiterB = await loginAs('recruiter.b@rms.local');
    const techNovaId = recruiterA.user.memberships[0].company_id;

    const ok = await api(`/api/companies/${techNovaId}/dashboard`, { token: recruiterA.token });
    assert.equal(ok.status, 200);
    assert.ok(ok.data.total_jobs >= 4);
    assert.ok(ok.data.open_jobs >= 2);
    assert.ok(ok.data.total_applications >= 1);
    assert.ok(Array.isArray(ok.data.applications_by_status));
    assert.equal(typeof ok.data.offer_acceptance_rate, 'number');

    const denied = await api(`/api/companies/${techNovaId}/dashboard`, { token: recruiterB.token });
    assert.equal(denied.status, 403);
  });

  it('Platform admin dashboard and email logs enforce platform_admin role', async () => {
    const admin = await loginAs('admin@rms.local');
    const cand = await loginAs('candidate1@rms.local');

    const denied = await api('/api/admin/dashboard', { token: cand.token });
    assert.equal(denied.status, 403);

    const ok = await api('/api/admin/dashboard', { token: admin.token });
    assert.equal(ok.status, 200);
    assert.ok(ok.data.total_companies >= 3);
    assert.ok(ok.data.total_users >= 9);

    const logs = await api('/api/admin/email-logs?page=1&limit=10', { token: admin.token });
    assert.equal(logs.status, 200);
    assert.ok(logs.data.total >= 2);
  });

  it('Email failure logs status=failed without rolling back committed application transaction', async () => {
    const recruiterA = await loginAs('recruiter.a@rms.local');
    const cand2 = await loginAs('candidate2@rms.local');
    const techNovaId = recruiterA.user.memberships[0].company_id;

    let jobId;
    let appId;
    try {
      const jobRes = await api(`/api/companies/${techNovaId}/jobs`, {
        method: 'POST',
        token: recruiterA.token,
        body: {
          category_id: 1,
          title: `Email Resilience Test ${Date.now()}`,
          description: 'Verify email failure never rolls back committed apply transaction.',
          status: 'open',
        },
      });
      assert.equal(jobRes.status, 201);
      jobId = jobRes.data.id;

      // Inject failing SMTP transport
      emailService._setTransporterForTest({
        async sendMail() {
          throw new Error('SMTP_CONNECTION_REFUSED_SIMULATED');
        },
      });

      const applyRes = await api(`/api/jobs/${jobId}/applications`, {
        method: 'POST',
        token: cand2.token,
        body: { cover_letter: 'Testing email failure resilience' },
      });
      // Application MUST still succeed (201) despite SMTP failure!
      assert.equal(applyRes.status, 201);
      appId = applyRes.data.id;

      const failedLogs = await query(
        "SELECT status, error_message FROM email_logs WHERE event_type = 'APPLICATION_RECEIVED' AND related_entity_id = ?",
        [appId],
      );
      assert.equal(failedLogs.length, 1);
      assert.equal(failedLogs[0].status, 'failed');
      assert.ok(failedLogs[0].error_message.includes('SMTP_CONNECTION_REFUSED_SIMULATED'));
    } finally {
      emailService._setTransporterForTest(null);
      if (appId) {
        await execute("DELETE FROM email_logs WHERE related_entity_type = 'application' AND related_entity_id = ?", [appId]);
        await execute('DELETE FROM application_status_histories WHERE application_id = ?', [appId]);
        await execute('DELETE FROM applications WHERE id = ?', [appId]);
      }
      if (jobId) {
        await execute('DELETE FROM jobs WHERE id = ?', [jobId]);
      }
    }
  });
});
