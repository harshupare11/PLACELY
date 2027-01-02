import assert from 'node:assert/strict';
import { after, afterEach, describe, it } from 'node:test';
import {
  disconnectMongoTestConnection,
  ensureMongoTestConnection,
  startMongoTestApp,
  type MongoTestServer,
} from '../../helpers/mongo-test-harness.js';

const activeServers: MongoTestServer[] = [];

async function startServer(overrides: Record<string, string> = {}): Promise<MongoTestServer> {
  const srv = await startMongoTestApp(overrides);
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

describe('users & profile module HTTP API + Module 1 integration', () => {
  it('loads starter profile, updates profile/education/skills, and resets workspace cleanly', async (t) => {
    const probe = await ensureMongoTestConnection();
    if (!probe.ready) {
      t.skip(probe.skipReason);
      return;
    }

    const srv = await startServer();

    await disableLaunchGate(srv.apiUrl);

    // 1. Seeded workspace profile loads with real DB records
    const initRes = await fetch(`${srv.apiUrl}/profile`);
    assert.equal(initRes.status, 200);
    const initJson = (await initRes.json()) as {
      success: boolean;
      data: {
        user: { id: number; email: string; name: string; hasPassword: boolean };
        settings: { headline: string; location: string; accountTier: string; darkMode: boolean };
        education: Array<{ id: string; degree: string }>;
        skillGroups: Array<{ id: string; category: string; skills: string[] }>;
      };
    };
    assert.equal(initJson.success, true);
    assert.equal(initJson.data.user.id, 1);
    assert.equal(initJson.data.user.name, 'Alex Morgan');
    assert.equal(initJson.data.user.hasPassword, false);
    assert.equal(initJson.data.settings.accountTier, 'Pro Account');
    assert.equal(initJson.data.education.length, 2);
    assert.equal(initJson.data.skillGroups.length, 3);

    // 2. Update profile fields & preferences
    const patchRes = await fetch(`${srv.apiUrl}/profile`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Alex Rivera',
        headline: 'Principal Frontend Architect',
        location: 'New York, NY',
        darkMode: true,
        inAppReminders: false,
      }),
    });
    assert.equal(patchRes.status, 200);
    const patchJson = (await patchRes.json()) as {
      data: { settings: { name: string; headline: string; location: string; darkMode: boolean } };
    };
    assert.equal(patchJson.data.settings.name, 'Alex Rivera');
    assert.equal(patchJson.data.settings.headline, 'Principal Frontend Architect');
    assert.equal(patchJson.data.settings.location, 'New York, NY');
    assert.equal(patchJson.data.settings.darkMode, true);

    // 3. Education CRUD
    const addEduRes = await fetch(`${srv.apiUrl}/profile/education`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        degree: 'M.S. Distributed Systems',
        institution: 'UC Berkeley',
        period: '2022 - 2024',
        details: 'Thesis on edge caching',
      }),
    });
    assert.equal(addEduRes.status, 201);
    const addEduJson = (await addEduRes.json()) as {
      data: { item: { id: string }; education: Array<{ id: string; degree: string }> };
    };
    assert.equal(addEduJson.data.education.length, 3);
    const createdEduId = addEduJson.data.item.id;

    const editEduRes = await fetch(`${srv.apiUrl}/profile/education/${createdEduId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ period: '2022 - 2025' }),
    });
    assert.equal(editEduRes.status, 200);
    const editEduJson = (await editEduRes.json()) as { data: { item: { period: string } } };
    assert.equal(editEduJson.data.item.period, '2022 - 2025');

    const delEduRes = await fetch(`${srv.apiUrl}/profile/education/${createdEduId}`, {
      method: 'DELETE',
    });
    assert.equal(delEduRes.status, 200);

    const missingEduRes = await fetch(`${srv.apiUrl}/profile/education/${createdEduId}`, {
      method: 'DELETE',
    });
    assert.equal(missingEduRes.status, 404);

    // 4. Replace skill groups
    const skillsRes = await fetch(`${srv.apiUrl}/profile/skills`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        skillGroups: [
          { category: 'Architecture', skills: ['Systems Design', 'GraphQL'] },
        ],
      }),
    });
    assert.equal(skillsRes.status, 200);
    const skillsJson = (await skillsRes.json()) as {
      data: { skillGroups: Array<{ category: string; skills: string[] }> };
    };
    assert.equal(skillsJson.data.skillGroups.length, 1);
    assert.deepEqual(skillsJson.data.skillGroups[0]?.skills, ['Systems Design', 'GraphQL']);

    // 5. Reset profile restores defaults
    const resetRes = await fetch(`${srv.apiUrl}/profile/reset`, { method: 'POST' });
    assert.equal(resetRes.status, 200);
    const resetJson = (await resetRes.json()) as {
      data: {
        settings: { name: string; darkMode: boolean };
        education: unknown[];
        skillGroups: unknown[];
      };
    };
    assert.equal(resetJson.data.settings.name, 'Alex Morgan');
    assert.equal(resetJson.data.settings.darkMode, false);
    assert.equal(resetJson.data.education.length, 2);
    assert.equal(resetJson.data.skillGroups.length, 3);
  });

  it('supports user registration, login rate limiting, password rotation, and persistent logout', async (t) => {
    const probe = await ensureMongoTestConnection();
    if (!probe.ready) {
      t.skip(probe.skipReason);
      return;
    }

    const srv = await startServer({
      ADMIN_MAX_LOGIN_ATTEMPTS: '2',
      ADMIN_LOCK_WINDOW_MS: '60000',
    });

    // Register user #2
    const regRes = await fetch(`${srv.apiUrl}/users/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Jordan Lee',
        email: 'Jordan@Placely.Dev',
        password: 'JordanPassword1!',
        headline: 'Backend Engineer',
        location: 'Austin, TX',
      }),
    });
    assert.equal(regRes.status, 201);
    const regJson = (await regRes.json()) as {
      data: { token: string; user: { id: number; email: string; name: string } };
    };
    assert.equal(regJson.data.user.email, 'jordan@placely.dev');
    assert.equal(regJson.data.user.id, 2);

    // Duplicate registration returns 409 CONFLICT
    const dupRes = await fetch(`${srv.apiUrl}/users/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Duplicate',
        email: 'jordan@placely.dev',
        password: 'Password123!',
      }),
    });
    assert.equal(dupRes.status, 409);

    // /users/me returns Jordan's isolated profile
    const meRes = await fetch(`${srv.apiUrl}/users/me`, {
      headers: { Authorization: `Bearer ${regJson.data.token}` },
    });
    assert.equal(meRes.status, 200);
    const meJson = (await meRes.json()) as {
      data: { user: { id: number; name: string }; education: unknown[] };
    };
    assert.equal(meJson.data.user.id, 2);
    assert.equal(meJson.data.education.length, 0);

    // Password rotation requires valid currentPassword
    const wrongRot = await fetch(`${srv.apiUrl}/users/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${regJson.data.token}`,
      },
      body: JSON.stringify({
        currentPassword: 'WrongPassword1!',
        newPassword: 'JordanPassword2!',
      }),
    });
    assert.equal(wrongRot.status, 401);
    const wrongRotJson = (await wrongRot.json()) as {
      error: { details: { reason: string } };
    };
    assert.equal(wrongRotJson.error.details.reason, 'INVALID_CURRENT_PASSWORD');

    const okRot = await fetch(`${srv.apiUrl}/users/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${regJson.data.token}`,
      },
      body: JSON.stringify({
        currentPassword: 'JordanPassword1!',
        newPassword: 'JordanPassword2!',
      }),
    });
    assert.equal(okRot.status, 200);

    // Logout revokes token
    const logoutRes = await fetch(`${srv.apiUrl}/users/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${regJson.data.token}` },
    });
    assert.equal(logoutRes.status, 200);

    const afterLogout = await fetch(`${srv.apiUrl}/users/me`, {
      headers: { Authorization: `Bearer ${regJson.data.token}` },
    });
    assert.equal(afterLogout.status, 401);

    // Brute-force login rate limit
    for (let i = 0; i < 2; i += 1) {
      const badLogin = await fetch(`${srv.apiUrl}/users/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'jordan@placely.dev', password: 'Nope!' }),
      });
      if (badLogin.status !== 401) {
        console.log('BAD LOGIN STATUS:', badLogin.status);
        console.log('BAD LOGIN RESPONSE:', await badLogin.text());
      }
      assert.equal(badLogin.status, 401);
    }

    const lockedLogin = await fetch(`${srv.apiUrl}/users/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'jordan@placely.dev', password: 'JordanPassword2!' }),
    });
    assert.equal(lockedLogin.status, 429);
  });

  it('enforces cross-role permission boundaries, Module 1 launch gate, tier sync, and support triage', async (t) => {
    const probe = await ensureMongoTestConnection();
    if (!probe.ready) {
      t.skip(probe.skipReason);
      return;
    }

    const srv = await startServer();

    // Claim Module 1 admin
    const adminSetupRes = await fetch(`${srv.apiUrl}/admin/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@placely.dev', password: 'AdminPassword1!' }),
    });
    assert.equal(adminSetupRes.status, 201);
    const adminToken = (
      (await adminSetupRes.json()) as { data: { token: string } }
    ).data.token;

    // Register user #2
    const userRegRes = await fetch(`${srv.apiUrl}/users/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Sam Patel',
        email: 'sam@placely.dev',
        password: 'SamPassword1!',
      }),
    });
    const userToken = ((await userRegRes.json()) as { data: { token: string } }).data.token;

    // Role boundaries: user token cannot access admin endpoints or other users' resources
    assert.equal(
      (
        await fetch(`${srv.apiUrl}/admin/session`, {
          headers: { Authorization: `Bearer ${userToken}` },
        })
      ).status,
      401
    );
    assert.equal(
      (
        await fetch(`${srv.apiUrl}/users`, {
          headers: { Authorization: `Bearer ${userToken}` },
        })
      ).status,
      403
    );
    assert.equal(
      (
        await fetch(`${srv.apiUrl}/profile?userId=1`, {
          headers: { Authorization: `Bearer ${userToken}` },
        })
      ).status,
      403
    );
    assert.equal(
      (
        await fetch(`${srv.apiUrl}/profile/education/edu-1`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${userToken}` },
        })
      ).status,
      404
    );
    assert.equal(
      (
        await fetch(`${srv.apiUrl}/profile/support-requests?scope=all`, {
          headers: { Authorization: `Bearer ${userToken}` },
        })
      ).status,
      403
    );

    // User submits support request; cannot triage it themselves
    const supCreateRes = await fetch(`${srv.apiUrl}/profile/support-requests`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userToken}`,
      },
      body: JSON.stringify({ message: 'Need help exporting resume PDFs.' }),
    });
    assert.equal(supCreateRes.status, 201);
    const supId = (
      (await supCreateRes.json()) as { data: { supportRequest: { id: string } } }
    ).data.supportRequest.id;

    assert.equal(
      (
        await fetch(`${srv.apiUrl}/profile/support-requests/${supId}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${userToken}`,
          },
          body: JSON.stringify({ status: 'resolved' }),
        })
      ).status,
      403
    );

    // Admin lists users, lists all support requests, and marks ticket resolved
    const usersListRes = await fetch(`${srv.apiUrl}/users`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(usersListRes.status, 200);
    const usersListJson = (await usersListRes.json()) as {
      data: { users: Array<{ email: string }> };
    };
    assert.equal(usersListJson.data.users.length, 2);

    const allTicketsRes = await fetch(`${srv.apiUrl}/profile/support-requests?scope=all`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(allTicketsRes.status, 200);

    const triageRes = await fetch(`${srv.apiUrl}/profile/support-requests/${supId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ status: 'resolved' }),
    });
    assert.equal(triageRes.status, 200);
    const triageJson = (await triageRes.json()) as {
      data: { supportRequest: { status: string } };
    };
    assert.equal(triageJson.data.supportRequest.status, 'resolved');

    // Module 1 governance config enforces launch gate & propagates tier override to Module 2
    const govRes = await fetch(`${srv.apiUrl}/admin/config`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        requireLoginOnLaunch: true,
        accountTierOverride: 'Enterprise Cohort',
      }),
    });
    assert.equal(govRes.status, 200);

    // Unauthenticated /profile is now blocked with 401
    const gatedProfile = await fetch(`${srv.apiUrl}/profile`);
    assert.equal(gatedProfile.status, 401);

    // Authenticated user/admin can still fetch /profile and sees updated Enterprise Cohort tier
    const authedProfile = await fetch(`${srv.apiUrl}/profile`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    assert.equal(authedProfile.status, 200);
    const authedProfileJson = (await authedProfile.json()) as {
      data: { settings: { accountTier: string } };
    };
    assert.equal(authedProfileJson.data.settings.accountTier, 'Enterprise Cohort');

    // Module 1 audit log includes Module 2 cross-module security events
    const sessionRes = await fetch(`${srv.apiUrl}/admin/session`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const sessionJson = (await sessionRes.json()) as {
      data: { auditLogs: Array<{ action: string }> };
    };
    const actions = sessionJson.data.auditLogs.map((l) => l.action);
    assert.ok(actions.includes('User Account Registered'));
    assert.ok(actions.includes('Support Request Submitted'));
    assert.ok(actions.includes('Support Request Updated'));
  });
});
