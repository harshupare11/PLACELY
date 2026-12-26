import assert from 'node:assert/strict';
import type http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, it } from 'node:test';
import { createApp } from '../../../src/app.js';
import { createLogger } from '../../../src/common/logger.js';
import { loadConfig } from '../../../src/config/env.js';
import { createDatabaseClient } from '../../../src/database/client.js';
import { runMigrations } from '../../../src/database/migrator.js';

interface TestServer {
  apiUrl: string;
  close: () => Promise<void>;
}

const activeServers: TestServer[] = [];

async function startServer(): Promise<TestServer> {
  const config = loadConfig(
    {
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      DATABASE_PATH: ':memory:',
      API_PREFIX: '/api/v1',
      ADMIN_SESSION_SECRET: 'admin-test-secret-0123456789abcdef',
      USER_SESSION_SECRET: 'user-test-secret-fedcba9876543210',
    },
    { loadDotEnv: false }
  );

  const logger = createLogger({ level: config.logLevel });
  const dbClient = createDatabaseClient(config.databasePath);
  const db = dbClient.connect();
  runMigrations(db);

  const app = createApp({ config, logger, dbClient });
  const server = await new Promise<http.Server>((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  const address = server.address() as AddressInfo;

  const instance: TestServer = {
    apiUrl: `http://127.0.0.1:${address.port}/api/v1`,
    close: async () => {
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
      dbClient.close();
    },
  };

  activeServers.push(instance);
  return instance;
}

afterEach(async () => {
  while (activeServers.length > 0) {
    const s = activeServers.pop()!;
    await s.close();
  }
});

describe('interviews module HTTP API + cross-module integration', () => {
  it('schedules, updates, deletes, and resets interviews while promoting applications', async () => {
    const srv = await startServer();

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

  it('enforces multi-user isolation and admin inspection for interviews', async () => {
    const srv = await startServer();

    const adminSetupRes = await fetch(`${srv.apiUrl}/admin/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@placely.dev', password: 'AdminPassword1!' }),
    });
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
});

