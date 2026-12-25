import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { pool, query, execute } from '../src/config/db.js';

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
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return { status: res.status, data: await res.json(), contentType };
  }
  return { status: res.status, data: Buffer.from(await res.arrayBuffer()), contentType };
}

async function loginAs(email, password = 'Demo@12345') {
  const res = await api('/api/auth/login', { method: 'POST', body: { email, password } });
  assert.equal(res.status, 200, `Login failed for ${email}`);
  return res.data;
}

describe('Phase 4B — End-to-End Recruitment Workflow & Failure Scenarios', () => {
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

  it('Full E2E workflow: Apply -> Review -> Schedule Interview -> Feedback -> Offer -> Accept -> Hired + Security checks', async () => {
    const recruiterA = await loginAs('recruiter.a@rms.local');
    const interviewerA1 = await loginAs('interviewer.a@rms.local');
    const interviewerA2 = await loginAs('interviewer.a2@rms.local');
    const recruiterB = await loginAs('recruiter.b@rms.local');
    const cand1 = await loginAs('candidate1@rms.local');
    const cand2 = await loginAs('candidate2@rms.local');

    const techNovaId = recruiterA.user.memberships[0].company_id;
    const interviewerA1MembershipId = interviewerA1.user.memberships[0].id;

    let jobId;
    let appId;
    let interviewId;
    try {
      // 1. Recruiter A posts an open job
      const jobRes = await api(`/api/companies/${techNovaId}/jobs`, {
        method: 'POST',
        token: recruiterA.token,
        body: {
          category_id: 1,
          title: `E2E Node.js Role ${Date.now()}`,
          description: 'End-to-end verification job for RMS hiring workflow.',
          location: 'Ho Chi Minh City',
          work_mode: 'hybrid',
          salary_min: 20000000,
          salary_max: 30000000,
          status: 'open',
          skill_ids: [1, 4],
        },
      });
      assert.equal(jobRes.status, 201);
      jobId = jobRes.data.id;

      // 2. Candidate 2 applies (Transaction #1: CV snapshot + pending + history)
      const applyRes = await api(`/api/jobs/${jobId}/applications`, {
        method: 'POST',
        token: cand2.token,
        body: { cover_letter: 'I have 3 years of Node.js and MySQL experience.' },
      });
      assert.equal(applyRes.status, 201);
      appId = applyRes.data.id;
      assert.equal(applyRes.data.status, 'pending');
      assert.equal(applyRes.data.status_histories.length, 1);

      // 3. Duplicate application rejected (409)
      const dupRes = await api(`/api/jobs/${jobId}/applications`, {
        method: 'POST',
        token: cand2.token,
        body: { cover_letter: 'Duplicate attempt' },
      });
      assert.equal(dupRes.status, 409);
      assert.equal(dupRes.data.error.code, 'DUPLICATE_APPLICATION');

      // 4. Cross-candidate & cross-company CV snapshot download blocked (403); owner & recruiter allowed (200)
      const cand1Download = await api(`/api/applications/${appId}/resume`, { token: cand1.token });
      assert.equal(cand1Download.status, 403);
      const companyBDownload = await api(`/api/applications/${appId}/resume`, { token: recruiterB.token });
      assert.equal(companyBDownload.status, 403);
      const recruiterADownload = await api(`/api/applications/${appId}/resume`, { token: recruiterA.token });
      assert.equal(recruiterADownload.status, 200);
      assert.ok(recruiterADownload.data.toString('utf8').startsWith('%PDF-1.4'));

      // 5. Recruiter A reviews application (pending -> reviewing)
      const reviewRes = await api(`/api/companies/${techNovaId}/applications/${appId}/status`, {
        method: 'PATCH',
        token: recruiterA.token,
        body: { status: 'reviewing', note: 'CV matches backend requirements' },
      });
      assert.equal(reviewRes.status, 200);
      assert.equal(reviewRes.data.status, 'reviewing');

      // 6. Recruiter A schedules interview assigning interviewerA1 (Transaction #2 -> auto 'interviewing')
      const intRes = await api(`/api/companies/${techNovaId}/applications/${appId}/interviews`, {
        method: 'POST',
        token: recruiterA.token,
        body: {
          title: 'Technical Backend Round',
          scheduled_at: new Date(Date.now() + 86400000).toISOString(),
          duration_minutes: 60,
          mode: 'online',
          location_or_link: 'https://meet.example.com/e2e',
          participants: [{ company_membership_id: interviewerA1MembershipId, participant_role: 'lead' }],
        },
      });
      assert.equal(intRes.status, 201);
      interviewId = intRes.data.id;
      assert.equal(intRes.data.application_status, 'interviewing');

      // 7. Unassigned interviewer (interviewerA2) CANNOT submit feedback -> 403
      const unassignedFb = await api(`/api/interviews/${interviewId}/feedback`, {
        method: 'POST',
        token: interviewerA2.token,
        body: { rating: 4, recommendation: 'hire', comments: 'Unauthorized feedback attempt' },
      });
      assert.equal(unassignedFb.status, 403);
      assert.equal(unassignedFb.data.error.code, 'NOT_ASSIGNED_INTERVIEWER');

      // 8. Assigned interviewer (interviewerA1) submits feedback -> 201
      const assignedFb = await api(`/api/interviews/${interviewId}/feedback`, {
        method: 'POST',
        token: interviewerA1.token,
        body: {
          rating: 5,
          recommendation: 'strong_hire',
          strengths: 'Strong SQL and architecture',
          comments: 'Recommended to hire immediately.',
        },
      });
      assert.equal(assignedFb.status, 201);
      assert.equal(assignedFb.data.rating, 5);

      // 9. Recruiter A creates Offer #1 (draft) and sends it -> application becomes 'offered'
      const offerCreate = await api(`/api/companies/${techNovaId}/applications/${appId}/offers`, {
        method: 'POST',
        token: recruiterA.token,
        body: {
          salary_amount: 28000000,
          currency: 'VND',
          start_date: '2027-01-15',
          expires_at: new Date(Date.now() + 7 * 86400000).toISOString(),
          benefits: 'Health insurance, 13th month salary',
          send_now: false,
        },
      });
      assert.equal(offerCreate.status, 201);
      assert.equal(offerCreate.data.status, 'draft');
      const offerId = offerCreate.data.id;

      const offerSend = await api(`/api/companies/${techNovaId}/offers/${offerId}/send`, {
        method: 'POST',
        token: recruiterA.token,
      });
      assert.equal(offerSend.status, 200);
      assert.equal(offerSend.data.status, 'sent');
      assert.equal(offerSend.data.application_status, 'offered');

      // 10. Decision D4: Candidate CANNOT withdraw after offered -> 409
      const badWithdraw = await api(`/api/candidate/applications/${appId}/withdraw`, {
        method: 'POST',
        token: cand2.token,
        body: { note: 'Too late' },
      });
      assert.equal(badWithdraw.status, 409);
      assert.equal(badWithdraw.data.error.code, 'CANNOT_WITHDRAW');

      // 11. Candidate 1 CANNOT respond to Candidate 2's offer -> 403
      const wrongCandOffer = await api(`/api/candidate/offers/${offerId}/respond`, {
        method: 'POST',
        token: cand1.token,
        body: { decision: 'accepted' },
      });
      assert.equal(wrongCandOffer.status, 403);

      // 12. Candidate 2 accepts Offer #1 (Transaction #3 -> offer 'accepted', application 'hired', history recorded)
      const acceptRes = await api(`/api/candidate/offers/${offerId}/respond`, {
        method: 'POST',
        token: cand2.token,
        body: { decision: 'accepted', response_note: 'Excited to join TechNova!' },
      });
      assert.equal(acceptRes.status, 200);
      assert.equal(acceptRes.data.status, 'accepted');
      assert.equal(acceptRes.data.application_status, 'hired');

      // 13. Responding again to already-accepted offer -> 409
      const secondRespond = await api(`/api/candidate/offers/${offerId}/respond`, {
        method: 'POST',
        token: cand2.token,
        body: { decision: 'declined' },
      });
      assert.equal(secondRespond.status, 409);

      // Verify full history trail (pending -> reviewing -> interviewing -> offered -> hired)
      const finalApp = await api(`/api/candidate/applications/${appId}`, { token: cand2.token });
      assert.equal(finalApp.status, 200);
      assert.deepEqual(
        finalApp.data.status_histories.map((h) => h.to_status),
        ['pending', 'reviewing', 'interviewing', 'offered', 'hired'],
      );
    } finally {
      // Clean up test records in reverse FK order
      if (appId) {
        await execute(
          "DELETE FROM email_logs WHERE (related_entity_type = 'application' AND related_entity_id = ?) OR (related_entity_type = 'interview' AND related_entity_id = ?) OR (related_entity_type = 'offer' AND related_entity_id IN (SELECT id FROM offers WHERE application_id = ?))",
          [appId, interviewId || 0, appId],
        );
        await execute('DELETE FROM offers WHERE application_id = ?', [appId]);
        if (interviewId) {
          await execute(
            'DELETE f FROM interview_feedback f JOIN interview_participants ip ON ip.id = f.interview_participant_id WHERE ip.interview_id = ?',
            [interviewId],
          );
          await execute('DELETE FROM interview_participants WHERE interview_id = ?', [interviewId]);
          await execute('DELETE FROM interviews WHERE id = ?', [interviewId]);
        }
        await execute('DELETE FROM application_status_histories WHERE application_id = ?', [appId]);
        await execute('DELETE FROM applications WHERE id = ?', [appId]);
      }
      if (jobId) {
        await execute('DELETE FROM jobs WHERE id = ?', [jobId]);
      }
    }
  });

  it('Failure scenarios: closed job rejects apply (409), cross-company applications denied (403)', async () => {
    const cand1 = await loginAs('candidate1@rms.local');
    const recruiterB = await loginAs('recruiter.b@rms.local');

    const [closedJob] = await query("SELECT id FROM jobs WHERE status = 'closed' LIMIT 1");
    assert.ok(closedJob, 'Seeded closed job should exist');

    const closedApply = await api(`/api/jobs/${closedJob.id}/applications`, {
      method: 'POST',
      token: cand1.token,
      body: { cover_letter: 'Trying closed job' },
    });
    assert.equal(closedApply.status, 409);
    assert.equal(closedApply.data.error.code, 'JOB_NOT_OPEN');

    // Recruiter B cannot list TechNova (company 1) applications
    const crossApps = await api('/api/companies/1/applications', { token: recruiterB.token });
    assert.equal(crossApps.status, 403);
  });
});

