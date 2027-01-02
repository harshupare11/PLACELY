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

describe('feed module HTTP API + cross-module event recording', () => {
  it('serves seeded feed state and records application, interview, and resume events', async (t) => {
    const probe = await ensureMongoTestConnection();
    if (!probe.ready) {
      t.skip(probe.skipReason);
      return;
    }

    const srv = await startServer();

    await disableLaunchGate(srv.apiUrl);

    const activitiesRes = await fetch(`${srv.apiUrl}/feed/activities`);
    assert.equal(activitiesRes.status, 200);
    const activitiesJson = (await activitiesRes.json()) as {
      data: { activities: Array<{ id: string; type: string; prefixText: string }> };
    };
    assert.equal(activitiesJson.data.activities.length, 4);
    assert.equal(activitiesJson.data.activities[0]?.id, 'act-1');

    const notificationsRes = await fetch(`${srv.apiUrl}/feed/notifications`);
    const notificationsJson = (await notificationsRes.json()) as {
      data: { notifications: Array<{ id: string; read: boolean; title: string }> };
    };
    assert.equal(notificationsJson.data.notifications.length, 3);
    assert.equal(
      notificationsJson.data.notifications.filter((n) => !n.read).length,
      2
    );

    const markReadRes = await fetch(`${srv.apiUrl}/feed/notifications/notif-1/read`, {
      method: 'PATCH',
    });
    assert.equal(markReadRes.status, 200);
    const markReadJson = (await markReadRes.json()) as {
      data: { notifications: Array<{ id: string; read: boolean }> };
    };
    assert.equal(
      markReadJson.data.notifications.find((n) => n.id === 'notif-1')?.read,
      true
    );

    assert.equal(
      (
        await fetch(`${srv.apiUrl}/feed/notifications/notif-missing/read`, {
          method: 'PATCH',
        })
      ).status,
      404
    );

    const markAllRes = await fetch(`${srv.apiUrl}/feed/notifications/read-all`, {
      method: 'POST',
    });
    const markAllJson = (await markAllRes.json()) as {
      data: { notifications: Array<{ read: boolean }> };
    };
    assert.equal(markAllJson.data.notifications.every((n) => n.read), true);

    const createAppRes = await fetch(`${srv.apiUrl}/applications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        company: 'Cloudflare',
        role: 'Systems UI Engineer',
        appliedDate: '2026-12-20',
      }),
    });
    assert.equal(createAppRes.status, 201);

    const offerRes = await fetch(`${srv.apiUrl}/applications/app-3/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Selected' }),
    });
    assert.equal(offerRes.status, 200);

    const rejectedRes = await fetch(`${srv.apiUrl}/applications/app-2/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Rejected' }),
    });
    assert.equal(rejectedRes.status, 200);

    const uploadRes = await fetch(`${srv.apiUrl}/resumes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileName: 'New Resume.pdf' }),
    });
    assert.equal(uploadRes.status, 201);

    const interviewRes = await fetch(`${srv.apiUrl}/interviews`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        applicationId: 'app-2',
        roundType: 'HR / Culture',
        format: 'Video',
        scheduledDate: '2026-12-29',
        scheduledTime: '11:00',
      }),
    });
    assert.equal(interviewRes.status, 201);

    const activitiesAfterRes = await fetch(`${srv.apiUrl}/feed/activities`);
    const activitiesAfterJson = (await activitiesAfterRes.json()) as {
      data: { activities: Array<{ type: string; prefixText: string }> };
    };
    const activityTypes = activitiesAfterJson.data.activities.map((a) => a.type);
    assert.ok(activityTypes.includes('applied'));
    assert.ok(activityTypes.includes('offer'));
    assert.ok(activityTypes.includes('status'));
    assert.ok(activityTypes.includes('resume'));
    assert.ok(activityTypes.includes('interview'));

    const notificationsAfterRes = await fetch(`${srv.apiUrl}/feed/notifications`);
    const notificationsAfterJson = (await notificationsAfterRes.json()) as {
      data: { notifications: Array<{ title: string; targetAppId?: string }> };
    };
    assert.ok(
      notificationsAfterJson.data.notifications.some(
        (n) => n.title === 'Offer received from Google' && n.targetAppId === 'app-3'
      )
    );
    assert.ok(
      notificationsAfterJson.data.notifications.some((n) => n.title === 'Scheduled: Stripe')
    );

    const resetRes = await fetch(`${srv.apiUrl}/feed/activities/reset`, {
      method: 'POST',
    });
    assert.equal(resetRes.status, 200);
    const resetJson = (await resetRes.json()) as {
      data: {
        activities: Array<{ id: string }>;
        notifications: Array<{ id: string; read: boolean }>;
      };
    };
    assert.equal(resetJson.data.activities.length, 4);
    assert.equal(resetJson.data.notifications.length, 3);
    assert.equal(resetJson.data.notifications.filter((n) => !n.read).length, 2);
  });

  it('keeps feed data isolated per user', async (t) => {
    const probe = await ensureMongoTestConnection();
    if (!probe.ready) {
      t.skip(probe.skipReason);
      return;
    }

    const srv = await startServer();

    const userRegRes = await fetch(`${srv.apiUrl}/users/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'User Two',
        email: 'two@placely.dev',
        password: 'TwoPassword1!',
      }),
    });
    const userToken = ((await userRegRes.json()) as { data: { token: string } }).data.token;

    const activitiesRes = await fetch(`${srv.apiUrl}/feed/activities`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    const activitiesJson = (await activitiesRes.json()) as {
      data: { activities: unknown[] };
    };
    assert.equal(activitiesJson.data.activities.length, 0);

    const notificationsRes = await fetch(`${srv.apiUrl}/feed/notifications`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    const notificationsJson = (await notificationsRes.json()) as {
      data: { notifications: unknown[] };
    };
    assert.equal(notificationsJson.data.notifications.length, 0);
  });
});

