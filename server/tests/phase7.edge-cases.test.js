import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { pool, query, execute } from '../src/config/db.js';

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
    return { status: res.status, data: await res.json(), contentType };
  }
  return { status: res.status, data: Buffer.from(await res.arrayBuffer()), contentType };
}

async function loginAs(email, password = 'Demo@12345') {
  const res = await api('/api/auth/login', { method: 'POST', body: { email, password } });
  assert.equal(res.status, 200);
  return res.data;
}

describe('Phase 7 — Edge Cases, CV Snapshot Immutability, Offer Expiry & Suspended Account', () => {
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

  it('CV Snapshot Immutability: replacing current CV does NOT alter snapshot attached to prior application', async () => {
    const recruiterA = await loginAs('recruiter.a@rms.local');
    const techNovaId = recruiterA.user.memberships[0].company_id;

    // Register fresh candidate so we never touch seeded resumes
    const email = `snap_cand_${Date.now()}@rms.local`;
    let userId;
    let jobId;
    let appId;
    try {
      const reg = await api('/api/auth/register', {
        method: 'POST',
        body: { email, password: 'Password@123', name: 'Snapshot Test Candidate' },
      });
      assert.equal(reg.status, 201);
      userId = reg.data.user.id;
      const candToken = reg.data.token;

      // Upload CV v1
      const cvV1Content = '%PDF-1.4\n%CV_VERSION_1_IMMUTABLE_MARKER\n%%EOF\n';
      const form1 = new FormData();
      form1.append('resume', new Blob([cvV1Content], { type: 'application/pdf' }), 'cv-v1.pdf');
      const up1 = await api('/api/candidate/resume', { method: 'POST', token: candToken, formData: form1 });
      assert.equal(up1.status, 201);

      // Create job & apply with CV v1
      const jobRes = await api(`/api/companies/${techNovaId}/jobs`, {
        method: 'POST',
        token: recruiterA.token,
        body: {
          category_id: 1,
          title: `Snapshot Job ${Date.now()}`,
          description: 'Testing CV snapshot immutability on application.',
          status: 'open',
        },
      });
      assert.equal(jobRes.status, 201);
      jobId = jobRes.data.id;

      const applyRes = await api(`/api/jobs/${jobId}/applications`, {
        method: 'POST',
        token: candToken,
        body: { cover_letter: 'Applied with CV v1' },
      });
      assert.equal(applyRes.status, 201);
      appId = applyRes.data.id;

      // Now candidate replaces current CV with CV v2
      const cvV2Content = '%PDF-1.4\n%CV_VERSION_2_UPDATED_MARKER\n%%EOF\n';
      const form2 = new FormData();
      form2.append('resume', new Blob([cvV2Content], { type: 'application/pdf' }), 'cv-v2.pdf');
      const up2 = await api('/api/candidate/resume', { method: 'POST', token: candToken, formData: form2 });
      assert.equal(up2.status, 201);

      // Current CV download must return V2
      const currentDl = await api('/api/candidate/resume/download', { token: candToken });
      assert.equal(currentDl.status, 200);
      assert.ok(currentDl.data.toString('utf8').includes('CV_VERSION_2_UPDATED_MARKER'));

      // Prior application snapshot download MUST STILL return V1!
      const snapDl = await api(`/api/applications/${appId}/resume`, { token: recruiterA.token });
      assert.equal(snapDl.status, 200);
      assert.ok(snapDl.data.toString('utf8').includes('CV_VERSION_1_IMMUTABLE_MARKER'));
    } finally {
      if (appId) {
        await execute("DELETE FROM email_logs WHERE related_entity_type = 'application' AND related_entity_id = ?", [appId]);
        await execute('DELETE FROM application_status_histories WHERE application_id = ?', [appId]);
        await execute('DELETE FROM applications WHERE id = ?', [appId]);
      }
      if (jobId) await execute('DELETE FROM jobs WHERE id = ?', [jobId]);
      if (userId) {
        await execute('DELETE FROM candidate_profiles WHERE user_id = ?', [userId]);
        await execute('DELETE FROM user_roles WHERE user_id = ?', [userId]);
        await execute('DELETE FROM users WHERE id = ?', [userId]);
      }
    }
  });

  it('Offer Expiry & Multi-Version Rules: expired offer returns 409 OFFER_EXPIRED; blocks parallel sent offers', async () => {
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
          title: `Offer Edge Case Job ${Date.now()}`,
          description: 'Testing offer expiration and multi-version rules.',
          status: 'open',
        },
      });
      jobId = jobRes.data.id;

      const applyRes = await api(`/api/jobs/${jobId}/applications`, {
        method: 'POST',
        token: cand2.token,
        body: {},
      });
      appId = applyRes.data.id;

      // Move to shortlisted so offer can be created
      await api(`/api/companies/${techNovaId}/applications/${appId}/status`, {
        method: 'PATCH',
        token: recruiterA.token,
        body: { status: 'shortlisted' },
      });

      // Offer #1 already expired (expires_at in the past)
      const offer1 = await api(`/api/companies/${techNovaId}/applications/${appId}/offers`, {
        method: 'POST',
        token: recruiterA.token,
        body: {
          salary_amount: 20000000,
          start_date: '2027-02-01',
          expires_at: new Date(Date.now() - 3600 * 1000).toISOString(),
          send_now: true,
        },
      });
      assert.equal(offer1.status, 201);

      // Sending a second offer while offer #1 is still 'sent' must fail with 409 ACTIVE_OFFER_EXISTS
      const parallelOffer = await api(`/api/companies/${techNovaId}/applications/${appId}/offers`, {
        method: 'POST',
        token: recruiterA.token,
        body: {
          salary_amount: 22000000,
          start_date: '2027-02-01',
          expires_at: new Date(Date.now() + 7 * 86400000).toISOString(),
          send_now: true,
        },
      });
      assert.equal(parallelOffer.status, 409);
      assert.equal(parallelOffer.data.error.code, 'ACTIVE_OFFER_EXISTS');

      // Candidate tries to accept expired offer #1 -> 409 OFFER_EXPIRED and DB marks it expired
      const expiredRespond = await api(`/api/candidate/offers/${offer1.data.id}/respond`, {
        method: 'POST',
        token: cand2.token,
        body: { decision: 'accepted' },
      });
      assert.equal(expiredRespond.status, 409);
      assert.equal(expiredRespond.data.error.code, 'OFFER_EXPIRED');

      const [offerRow] = await query('SELECT status FROM offers WHERE id = ?', [offer1.data.id]);
      assert.equal(offerRow.status, 'expired');

      // Now Offer #2 can be sent and accepted cleanly!
      const offer2 = await api(`/api/companies/${techNovaId}/applications/${appId}/offers`, {
        method: 'POST',
        token: recruiterA.token,
        body: {
          salary_amount: 24000000,
          start_date: '2027-02-01',
          expires_at: new Date(Date.now() + 7 * 86400000).toISOString(),
          send_now: true,
        },
      });
      assert.equal(offer2.status, 201);
      assert.equal(offer2.data.offer_number, 2);

      const accept2 = await api(`/api/candidate/offers/${offer2.data.id}/respond`, {
        method: 'POST',
        token: cand2.token,
        body: { decision: 'accepted' },
      });
      assert.equal(accept2.status, 200);
      assert.equal(accept2.data.application_status, 'hired');
    } finally {
      if (appId) {
        await execute(
          "DELETE FROM email_logs WHERE (related_entity_type = 'application' AND related_entity_id = ?) OR (related_entity_type = 'offer' AND related_entity_id IN (SELECT id FROM offers WHERE application_id = ?))",
          [appId, appId],
        );
        await execute('DELETE FROM offers WHERE application_id = ?', [appId]);
        await execute('DELETE FROM application_status_histories WHERE application_id = ?', [appId]);
        await execute('DELETE FROM applications WHERE id = ?', [appId]);
      }
      if (jobId) await execute('DELETE FROM jobs WHERE id = ?', [jobId]);
    }
  });

  it('Suspended account is blocked on both login and authenticated requests (403 ACCOUNT_SUSPENDED)', async () => {
    const email = `suspended_${Date.now()}@rms.local`;
    let userId;
    try {
      const reg = await api('/api/auth/register', {
        method: 'POST',
        body: { email, password: 'Password@123', name: 'Suspended Test User' },
      });
      userId = reg.data.user.id;
      const token = reg.data.token;

      await execute("UPDATE users SET status = 'suspended' WHERE id = ?", [userId]);

      const meRes = await api('/api/auth/me', { token });
      assert.equal(meRes.status, 403);
      assert.equal(meRes.data.error.code, 'ACCOUNT_SUSPENDED');

      const loginRes = await api('/api/auth/login', {
        method: 'POST',
        body: { email, password: 'Password@123' },
      });
      assert.equal(loginRes.status, 403);
      assert.equal(loginRes.data.error.code, 'ACCOUNT_SUSPENDED');
    } finally {
      if (userId) {
        await execute('DELETE FROM user_roles WHERE user_id = ?', [userId]);
        await execute('DELETE FROM users WHERE id = ?', [userId]);
      }
    }
  });
});
