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

describe('applications module HTTP API + Modules 1 & 2 integration', () => {
  it('supports seeded list filtering/sorting/pagination, stats, full CRUD, notes, checklists, and reset', async (t) => {
    const probe = await ensureMongoTestConnection();
    if (!probe.ready) {
      t.skip(probe.skipReason);
      return;
    }

    const srv = await startServer();

    await disableLaunchGate(srv.apiUrl);

    // 1. Starter seeded applications + pipeline stats
    const listRes = await fetch(`${srv.apiUrl}/applications?page=1&limit=5&sort=recent`);
    assert.equal(listRes.status, 200);
    const listJson = (await listRes.json()) as {
      data: {
        applications: Array<{ id: string; company: string }>;
        pagination: { total: number; page: number; limit: number; totalPages: number };
        stats: { total: number; statusCounts: Record<string, number>; responseRate: number };
      };
    };
    assert.equal(listJson.data.applications.length, 5);
    assert.equal(listJson.data.pagination.total, 12);
    assert.equal(listJson.data.pagination.totalPages, 3);
    assert.equal(listJson.data.stats.total, 12);
    assert.equal(listJson.data.stats.statusCounts.Interview, 5);

    // Filter + search
    const filterRes = await fetch(
      `${srv.apiUrl}/applications?status=Interview&q=stripe&sort=company`
    );
    assert.equal(filterRes.status, 200);
    const filterJson = (await filterRes.json()) as {
      data: { applications: Array<{ company: string }> };
    };
    assert.equal(filterJson.data.applications.length, 1);
    assert.equal(filterJson.data.applications[0]?.company, 'Stripe');

    // Stats endpoint
    const statsRes = await fetch(`${srv.apiUrl}/applications/stats`);
    assert.equal(statsRes.status, 200);
    const statsJson = (await statsRes.json()) as { data: { stats: { total: number } } };
    assert.equal(statsJson.data.stats.total, 12);

    // 2. Create new application
    const createRes = await fetch(`${srv.apiUrl}/applications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        company: 'Cloudflare',
        role: 'Systems UI Engineer',
        location: 'Remote',
        appliedDate: '2026-12-20',
        followUpDate: '2026-12-28',
        status: 'Applied',
        jobUrl: 'https://cloudflare.com/careers/123',
        salaryRange: '$170k - $200k',
        notes: 'Initial referral submitted',
        recruiter: {
          name: 'Alex Smith',
          role: 'Recruiter',
          email: 'alex.smith@cloudflare.example',
        },
      }),
    });
    assert.equal(createRes.status, 201);
    const createJson = (await createRes.json()) as {
      data: {
        application: {
          id: string;
          company: string;
          timeline: Array<{ title: string }>;
          notesList: Array<{ id: string; text: string }>;
          checklist: Array<{ id: string; completed: boolean }>;
          recruiter?: { email: string };
        };
      };
    };
    const appId = createJson.data.application.id;
    assert.equal(createJson.data.application.company, 'Cloudflare');
    assert.equal(createJson.data.application.timeline.length, 1);
    assert.equal(createJson.data.application.notesList.length, 1);
    assert.equal(createJson.data.application.checklist.length, 1);
    assert.equal(createJson.data.application.recruiter?.email, 'alex.smith@cloudflare.example');

    // 3. Update fields & status transition appends timeline milestone
    const patchRes = await fetch(`${srv.apiUrl}/applications/${appId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ salaryRange: '$175k - $210k', status: 'Shortlisted' }),
    });
    assert.equal(patchRes.status, 200);
    const patchJson = (await patchRes.json()) as {
      data: { application: { status: string; salaryRange: string; timeline: unknown[] } };
    };
    assert.equal(patchJson.data.application.status, 'Shortlisted');
    assert.equal(patchJson.data.application.salaryRange, '$175k - $210k');
    assert.equal(patchJson.data.application.timeline.length, 2);

    const statusRes = await fetch(`${srv.apiUrl}/applications/${appId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Interview', note: 'Passed recruiter screen' }),
    });
    assert.equal(statusRes.status, 200);
    const statusJson = (await statusRes.json()) as {
      data: { application: { timeline: Array<{ description: string }> } };
    };
    assert.equal(statusJson.data.application.timeline.length, 3);
    assert.equal(
      statusJson.data.application.timeline[2]?.description,
      'Passed recruiter screen'
    );

    // 4. Notes add/delete
    const addNoteRes = await fetch(`${srv.apiUrl}/applications/${appId}/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Prepare Cloudflare Workers demo' }),
    });
    assert.equal(addNoteRes.status, 201);
    const noteId = (
      (await addNoteRes.json()) as { data: { note: { id: string } } }
    ).data.note.id;

    const delNoteRes = await fetch(`${srv.apiUrl}/applications/${appId}/notes/${noteId}`, {
      method: 'DELETE',
    });
    assert.equal(delNoteRes.status, 200);

    // 5. Checklist add/toggle/delete
    const addChkRes = await fetch(`${srv.apiUrl}/applications/${appId}/checklist`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Review system design notes' }),
    });
    assert.equal(addChkRes.status, 201);
    const chkId = (
      (await addChkRes.json()) as { data: { item: { id: string } } }
    ).data.item.id;

    const toggleChkRes = await fetch(`${srv.apiUrl}/applications/${appId}/checklist/${chkId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ completed: true }),
    });
    assert.equal(toggleChkRes.status, 200);
    const toggleChkJson = (await toggleChkRes.json()) as {
      data: { item: { completed: boolean } };
    };
    assert.equal(toggleChkJson.data.item.completed, true);

    const delChkRes = await fetch(`${srv.apiUrl}/applications/${appId}/checklist/${chkId}`, {
      method: 'DELETE',
    });
    assert.equal(delChkRes.status, 200);

    // 6. Delete application and verify 404 afterwards
    const delAppRes = await fetch(`${srv.apiUrl}/applications/${appId}`, {
      method: 'DELETE',
    });
    assert.equal(delAppRes.status, 200);

    const missingRes = await fetch(`${srv.apiUrl}/applications/${appId}`);
    assert.equal(missingRes.status, 404);

    // 7. Reset restores starter 12
    const resetRes = await fetch(`${srv.apiUrl}/applications/reset`, { method: 'POST' });
    assert.equal(resetRes.status, 200);
    const resetJson = (await resetRes.json()) as { data: { applications: unknown[] } };
    assert.equal(resetJson.data.applications.length, 12);
  });

  it('enforces multi-user data isolation, Module 1 launch gate, and admin audit trail', async (t) => {
    const probe = await ensureMongoTestConnection();
    if (!probe.ready) {
      t.skip(probe.skipReason);
      return;
    }

    const srv = await startServer();

    // Setup admin (Module 1)
    const adminSetupRes = await fetch(`${srv.apiUrl}/admin/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@placely.dev', password: 'AdminPassword1!' }),
    });
    assert.equal(adminSetupRes.status, 201);
    const adminToken = ((await adminSetupRes.json()) as { data: { token: string } }).data.token;

    // Register User #2 (Module 2)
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

    // User #2 starts with 0 applications (isolated from starter user #1's 12)
    const userListRes = await fetch(`${srv.apiUrl}/applications`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    assert.equal(userListRes.status, 200);
    const userListJson = (await userListRes.json()) as {
      data: { applications: unknown[] };
    };
    assert.equal(userListJson.data.applications.length, 0);

    // User #2 cannot query user #1 or mutate user #1's app-1
    assert.equal(
      (
        await fetch(`${srv.apiUrl}/applications?userId=1`, {
          headers: { Authorization: `Bearer ${userToken}` },
        })
      ).status,
      403
    );
    assert.equal(
      (
        await fetch(`${srv.apiUrl}/applications/app-1`, {
          headers: { Authorization: `Bearer ${userToken}` },
        })
      ).status,
      404
    );
    assert.equal(
      (
        await fetch(`${srv.apiUrl}/applications/app-1`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${userToken}` },
        })
      ).status,
      404
    );

    // User #2 creates their own application
    const userCreateRes = await fetch(`${srv.apiUrl}/applications`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userToken}`,
      },
      body: JSON.stringify({
        company: 'Datadog',
        role: 'Observability Engineer',
        appliedDate: '2026-12-21',
      }),
    });
    assert.equal(userCreateRes.status, 201);

    // Admin can inspect user #2's applications via ?userId=2
    const adminInspectRes = await fetch(`${srv.apiUrl}/applications?userId=2`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(adminInspectRes.status, 200);
    const adminInspectJson = (await adminInspectRes.json()) as {
      data: { applications: Array<{ company: string }> };
    };
    assert.equal(adminInspectJson.data.applications.length, 1);
    assert.equal(adminInspectJson.data.applications[0]?.company, 'Datadog');

    // Module 1 requireLoginOnLaunch gates unauthenticated /applications requests
    await fetch(`${srv.apiUrl}/admin/config`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ requireLoginOnLaunch: true }),
    });

    assert.equal((await fetch(`${srv.apiUrl}/applications`)).status, 401);
    assert.equal(
      (
        await fetch(`${srv.apiUrl}/applications`, {
          headers: { Authorization: `Bearer ${userToken}` },
        })
      ).status,
      200
    );

    // Audit log recorded application creation
    const sessionRes = await fetch(`${srv.apiUrl}/admin/session`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const sessionJson = (await sessionRes.json()) as {
      data: { auditLogs: Array<{ action: string }> };
    };
    assert.ok(sessionJson.data.auditLogs.some((a) => a.action === 'Application Created'));

    // Restore the neutral gate-off state for suites that rely on workspace mode.
    const restoreRes = await fetch(`${srv.apiUrl}/admin/config`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ requireLoginOnLaunch: false }),
    });
    assert.equal(restoreRes.status, 200);
  });
});
