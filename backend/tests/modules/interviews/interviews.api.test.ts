import assert from 'node:assert/strict';
import { after, afterEach, describe, it } from 'node:test';
import {
  disconnectMongoTestConnection,
  ensureMongoTestConnection,
  startMongoTestApp,
  type MongoTestServer,
} from '../../helpers/mongo-test-harness.js';

const activeServers: MongoTestServer[] = [];

async function startServer(): Promise<MongoTestServer> {
  const srv = await startMongoTestApp();
  activeServers.push(srv);
  return srv;
}

async function disableLaunchGate(apiUrl: string): Promise<void> {
  const setupRes = await fetch(`${apiUrl}/admin/setup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'gate@placely.dev', password: 'GatePassword1!' }),
  });
  assert.equal(setupRes.status, 201);
  const token = ((await setupRes.json()) as { data: { token: string } }).data.token;

  const patchRes = await fetch(`${apiUrl}/admin/config`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ requireLoginOnLaunch: false }),
  });
  assert.equal(patchRes.status, 200);
}

afterEach(async () => {
  while (activeServers.length > 0) {
    const s = activeServers.pop()!;
    await s.close();
  }
});

after(async () => {
  await disconnectMongoTestConnection();
});

describe('interviews module HTTP API + cross-module integration', () => {
  it('schedules, updates, deletes, and resets interviews while promoting applications', async (t) => {
    const probe = await ensureMongoTestConnection();
    if (!probe.ready) {
      t.skip(probe.skipReason);
      return;
    }

    const srv = await startServer();
    await disableLaunchGate(srv.apiUrl);

    const listRes = await fetch(`${srv.apiUrl}/interviews`);
    assert.equal(listRes.status, 200);
    const listJson = (await listRes.json()) as {
      data: { interviews: Array<{ id: string; company: string; prepNotes: string }> };
    };
    assert.equal(listJson.data.interviews.length, 5);
    assert.equal(listJson.data.interviews[0]?.id, 'int-1');
    assert.ok(listJson.data.interviews.some((i) => i.company === 'Vercel'));

    const statsRes = await fetch(`${srv.apiUrl}/interviews/stats`);
    assert.equal(statsRes.status, 200);
    const statsJson = (await statsRes.json()) as {
      data: { stats: { total: number; pendingAssessmentsCount: number } };
    };
    assert.equal(statsJson.data.stats.total, 5);
    assert.equal(statsJson.data.stats.pendingAssessmentsCount, 1);

    const createRes = await fetch(`${srv.apiUrl}/interviews`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        applicationId: 'app-3',
        roundType: 'Technical',
        format: 'Video',
        scheduledDate: '2026-12-30',
        scheduledTime: '09:15',
        actionUrl: 'https://meet.example.com/google-screen',
        interviewerInfo: 'Interviewer: Google hiring committee.',
        prepNotes: 'Rehearse referral story.',
      }),
    });
    assert.equal(createRes.status, 201);
    const createJson = (await createRes.json()) as {
      data: {
        interview: {
          id: string;
          company: string;
          role: string;
          displayTime: string;
          actionType: string;
          applicationId: string;
        };
        application: {
          id: string;
          status: string;
          timeline: Array<{ status: string }>;
        };
      };
    };
    const interviewId = createJson.data.interview.id;
    assert.equal(createJson.data.interview.company, 'Google');
    assert.equal(createJson.data.interview.role, 'Senior Frontend Engineer');
    assert.equal(createJson.data.interview.actionType, 'join');
    assert.ok(createJson.data.interview.displayTime.includes('Dec 30'));
    assert.equal(createJson.data.application.id, 'app-3');
    assert.equal(createJson.data.application.status, 'Interview');
    assert.equal(
      createJson.data.application.timeline[createJson.data.application.timeline.length - 1]
        ?.status,
      'Interview'
    );

    const activitiesRes = await fetch(`${srv.apiUrl}/feed/activities`);
    const activitiesJson = (await activitiesRes.json()) as {
      data: { activities: Array<{ prefixText: string }> };
    };
    assert.ok(
      activitiesJson.data.activities.some((a) => a.prefixText === 'Scheduled interview for ')
    );

    const notificationsRes = await fetch(`${srv.apiUrl}/feed/notifications`);
    const notificationsJson = (await notificationsRes.json()) as {
      data: { notifications: Array<{ title: string; targetTab: string }> };
    };
    assert.ok(
      notificationsJson.data.notifications.some(
        (n) => n.title === 'Scheduled: Google' && n.targetTab === 'interviews'
      )
    );

    const patchRes = await fetch(`${srv.apiUrl}/interviews/${interviewId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        scheduledDate: '2026-12-31',
        scheduledTime: '10:00',
        prepNotes: 'Updated prep notes',
        reminderLeadTime: '1 day before',
      }),
    });
    assert.equal(patchRes.status, 200);
    const patchJson = (await patchRes.json()) as {
      data: { interview: { displayTime: string; prepNotes: string; reminderLeadTime: string } };
    };
    assert.ok(patchJson.data.interview.displayTime.includes('Dec 31'));
    assert.equal(patchJson.data.interview.prepNotes, 'Updated prep notes');
    assert.equal(patchJson.data.interview.reminderLeadTime, '1 day before');

    const delRes = await fetch(`${srv.apiUrl}/interviews/${interviewId}`, {
      method: 'DELETE',
    });
    assert.equal(delRes.status, 200);
    assert.equal(
      (await fetch(`${srv.apiUrl}/interviews/${interviewId}`)).status,
      404
    );

    const resetRes = await fetch(`${srv.apiUrl}/interviews/reset`, { method: 'POST' });
    assert.equal(resetRes.status, 200);
    const resetJson = (await resetRes.json()) as {
      data: { interviews: unknown[] };
    };
    assert.equal(resetJson.data.interviews.length, 5);
  });

  it('enforces multi-user isolation and admin inspection for interviews', async (t) => {
    const probe = await ensureMongoTestConnection();
    if (!probe.ready) {
      t.skip(probe.skipReason);
      return;
    }

    const srv = await startServer();

    const adminSetupRes = await fetch(`${srv.apiUrl}/admin/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@placely.dev', password: 'AdminPassword1!' }),
    });
    assert.equal(adminSetupRes.status, 201);
    const adminToken = ((await adminSetupRes.json()) as { data: { token: string } }).data.token;

    const userRegRes = await fetch(`${srv.apiUrl}/users/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'User Two',
        email: 'two@placely.dev',
        password: 'TwoPassword1!',
      }),
    });
    assert.equal(userRegRes.status, 201);
    const userToken = ((await userRegRes.json()) as { data: { token: string } }).data.token;

    const userListRes = await fetch(`${srv.apiUrl}/interviews`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    assert.equal(userListRes.status, 200);
    const userListJson = (await userListRes.json()) as {
      data: { interviews: unknown[] };
    };
    assert.equal(userListJson.data.interviews.length, 0);

    assert.equal(
      (
        await fetch(`${srv.apiUrl}/interviews/int-1`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${userToken}`,
          },
          body: JSON.stringify({ prepNotes: 'hijack' }),
        })
      ).status,
      404
    );

    assert.equal(
      (
        await fetch(`${srv.apiUrl}/interviews`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${userToken}`,
          },
          body: JSON.stringify({
            applicationId: 'app-1',
            roundType: 'Technical',
            format: 'Video',
            scheduledDate: '2026-12-30',
            scheduledTime: '09:00',
          }),
        })
      ).status,
      404
    );

    const adminInspectRes = await fetch(`${srv.apiUrl}/interviews?userId=1`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(adminInspectRes.status, 200);
    const adminInspectJson = (await adminInspectRes.json()) as {
      data: { interviews: unknown[] };
    };
    assert.equal(adminInspectJson.data.interviews.length, 5);
  });

  it('accepts omitted and empty optional text fields (prepNotes, interviewerInfo, actionUrl)', async (t) => {
    const probe = await ensureMongoTestConnection();
    if (!probe.ready) {
      t.skip(probe.skipReason);
      return;
    }

    const srv = await startServer();

    // Move app-2 to Rejected first to mirror the cross-module feed workflow.
    const rejectRes = await fetch(`${srv.apiUrl}/applications/app-2/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Rejected' }),
    });
    assert.equal(rejectRes.status, 200);

    // Regression: Mongoose `required: true` with `default: ''` previously rejected `prepNotes: ''` with 500.
    const createRes = await fetch(`${srv.apiUrl}/interviews`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        applicationId: 'app-2',
        roundType: 'HR / Culture',
        format: 'Video',
        scheduledDate: '2026-12-29',
        scheduledTime: '11:00',
        prepNotes: '',
        interviewerInfo: '',
        actionUrl: '',
      }),
    });
    assert.equal(createRes.status, 201);
    const createJson = (await createRes.json()) as {
      data: {
        interview: { id: string; prepNotes: string; actionUrl: string; interviewerInfo: string };
        application: { id: string; status: string };
      };
    };
    assert.equal(createJson.data.interview.prepNotes, '');
    assert.equal(createJson.data.application.id, 'app-2');
    assert.equal(createJson.data.application.status, 'Interview');

    // Clearing prepNotes and actionUrl on update must also succeed.
    const patchRes = await fetch(`${srv.apiUrl}/interviews/${createJson.data.interview.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prepNotes: '', interviewerInfo: '', actionUrl: '' }),
    });
    assert.equal(patchRes.status, 200);
    const patchJson = (await patchRes.json()) as {
      data: { interview: { prepNotes: string; interviewerInfo: string; actionUrl: string } };
    };
    assert.equal(patchJson.data.interview.prepNotes, '');
    assert.equal(patchJson.data.interview.interviewerInfo, '');
    assert.equal(patchJson.data.interview.actionUrl, '');

    // Confirm feed activity and notification were written.
    const [activitiesRes, notificationsRes] = await Promise.all([
      fetch(`${srv.apiUrl}/feed/activities`),
      fetch(`${srv.apiUrl}/feed/notifications`),
    ]);
    assert.equal(activitiesRes.status, 200);
    assert.equal(notificationsRes.status, 200);
    const activitiesJson = (await activitiesRes.json()) as {
      data: { activities: Array<{ type: string; highlightText: string }> };
    };
    const notificationsJson = (await notificationsRes.json()) as {
      data: { notifications: Array<{ title: string }> };
    };
    assert.ok(
      activitiesJson.data.activities.some(
        (a) => a.type === 'interview' && a.highlightText === 'Stripe'
      )
    );
    assert.ok(
      notificationsJson.data.notifications.some((n) => n.title === 'Scheduled: Stripe')
    );
  });
});

