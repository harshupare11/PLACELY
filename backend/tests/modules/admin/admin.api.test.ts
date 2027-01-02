import assert from 'node:assert/strict';
import { after, afterEach, describe, it } from 'node:test';
import {
  AdminAccountModel,
  type AdminAccountMongoRecord,
} from '../../../src/database/models/admin-account.model.js';
import {
  disconnectMongoTestConnection,
  ensureMongoTestConnection,
  startMongoTestApp,
} from '../../helpers/mongo-test-harness.js';

interface AdminTestServer {
  baseUrl: string;
  close: () => Promise<void>;
}

const activeServers: AdminTestServer[] = [];

async function startAdminServer(
  overrides: Record<string, string> = {},
  options: { resetCollections?: boolean; launchGate?: boolean } = {}
): Promise<AdminTestServer> {
  const srv = await startMongoTestApp(overrides, {
    launchGate: true,
    ...options,
  });
  const instance: AdminTestServer = {
    baseUrl: `${srv.apiUrl}/admin`,
    close: srv.close,
  };

  activeServers.push(instance);
  return instance;
}

afterEach(async () => {
  while (activeServers.length > 0) {
    const server = activeServers.pop()!;
    await server.close();
  }
});

after(async () => {
  await disconnectMongoTestConnection();
});

describe('admin module HTTP API', () => {
  it('supports full setup, session, config update, password rotation, audit logs, and persistent logout', async (t) => {
    const probe = await ensureMongoTestConnection();
    if (!probe.ready) {
      t.skip(probe.skipReason);
      return;
    }

    const srv1 = await startAdminServer();

    // 1. Initial status requires setup
    const statusRes = await fetch(`${srv1.baseUrl}/status`);
    assert.equal(statusRes.status, 200);
    const statusJson = (await statusRes.json()) as {
      success: boolean;
      data: {
        configuredViaEnv: boolean;
        needsSetup: boolean;
        requireLoginOnLaunch: boolean;
        accountTierOverride: string;
        systemAnnouncement: string;
      };
    };
    assert.equal(statusJson.success, true);
    assert.equal(statusJson.data.configuredViaEnv, false);
    assert.equal(statusJson.data.needsSetup, true);
    assert.equal(statusJson.data.accountTierOverride, 'Pro Account');
    // Stage 2 behavior: the admin login gate is the default first screen.
    assert.equal(statusJson.data.requireLoginOnLaunch, true);

    // 2. Login before setup returns 400
    const preLoginRes = await fetch(`${srv1.baseUrl}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@placely.dev', password: 'Password123!' }),
    });
    assert.equal(preLoginRes.status, 400);

    // 3. Protected route rejects unauthenticated access
    const unauthRes = await fetch(`${srv1.baseUrl}/session`);
    assert.equal(unauthRes.status, 401);

    // 4. First-run setup claims admin and stores hashed password
    const setupRes = await fetch(`${srv1.baseUrl}/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'Admin@Placely.Dev', password: 'InitialPassword1!' }),
    });
    assert.equal(setupRes.status, 201);
    const setupJson = (await setupRes.json()) as {
      success: boolean;
      data: { token: string; admin: { email: string; role: string } };
    };
    assert.equal(setupJson.success, true);
    assert.equal(setupJson.data.admin.email, 'admin@placely.dev');
    assert.ok(setupJson.data.token.includes('.'));

    const storedAccount = await AdminAccountModel.findById(1).lean<AdminAccountMongoRecord | null>();
    assert.ok(storedAccount);
    assert.equal(storedAccount.email, 'admin@placely.dev');
    assert.notEqual(storedAccount.passwordHash, 'InitialPassword1!');
    assert.ok(storedAccount.salt.length >= 32);

    // 5. Duplicate setup is forbidden
    const dupSetupRes = await fetch(`${srv1.baseUrl}/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'other@placely.dev', password: 'AnotherPassword1!' }),
    });
    assert.equal(dupSetupRes.status, 403);

    // 6. Session returns config and audit log
    const sessionRes = await fetch(`${srv1.baseUrl}/session`, {
      headers: { Authorization: `Bearer ${setupJson.data.token}` },
    });
    assert.equal(sessionRes.status, 200);
    const sessionJson = (await sessionRes.json()) as {
      data: {
        admin: { email: string };
        auditLogs: Array<{ action: string }>;
      };
    };
    assert.equal(sessionJson.data.admin.email, 'admin@placely.dev');
    assert.equal(sessionJson.data.auditLogs[0]?.action, 'Admin Account Claimed');

    // 7. Governance config update persists and is visible in public status
    const patchRes = await fetch(`${srv1.baseUrl}/config`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${setupJson.data.token}`,
      },
      body: JSON.stringify({
        requireLoginOnLaunch: true,
        accountTierOverride: 'Enterprise Cohort',
        systemAnnouncement: 'Q4 Sprint Active',
      }),
    });
    assert.equal(patchRes.status, 200);

    const statusAfterPatch = (await (await fetch(`${srv1.baseUrl}/status`)).json()) as {
      data: {
        needsSetup: boolean;
        requireLoginOnLaunch: boolean;
        accountTierOverride: string;
        systemAnnouncement: string;
      };
    };
    assert.equal(statusAfterPatch.data.needsSetup, false);
    assert.equal(statusAfterPatch.data.requireLoginOnLaunch, true);
    assert.equal(statusAfterPatch.data.accountTierOverride, 'Enterprise Cohort');
    assert.equal(statusAfterPatch.data.systemAnnouncement, 'Q4 Sprint Active');

    // 8. Wrong current password returns 401 with INVALID_CURRENT_PASSWORD reason
    const wrongPwRes = await fetch(`${srv1.baseUrl}/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${setupJson.data.token}`,
      },
      body: JSON.stringify({
        currentPassword: 'WrongPassword1!',
        newPassword: 'RotatedPassword2!',
      }),
    });
    assert.equal(wrongPwRes.status, 401);
    const wrongPwJson = (await wrongPwRes.json()) as {
      error: { details: { reason: string } };
    };
    assert.equal(wrongPwJson.error.details.reason, 'INVALID_CURRENT_PASSWORD');

    // 9. Password rotation updates credentials
    const rotateRes = await fetch(`${srv1.baseUrl}/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${setupJson.data.token}`,
      },
      body: JSON.stringify({
        currentPassword: 'InitialPassword1!',
        newPassword: 'RotatedPassword2!',
      }),
    });
    assert.equal(rotateRes.status, 200);

    const oldLoginRes = await fetch(`${srv1.baseUrl}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@placely.dev', password: 'InitialPassword1!' }),
    });
    assert.equal(oldLoginRes.status, 401);

    const newLoginRes = await fetch(`${srv1.baseUrl}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@placely.dev', password: 'RotatedPassword2!' }),
    });
    assert.equal(newLoginRes.status, 200);
    const newLoginJson = (await newLoginRes.json()) as { data: { token: string } };

    // 10. Audit log listing with limit and clearing
    const logsRes = await fetch(`${srv1.baseUrl}/audit-logs?limit=2`, {
      headers: { Authorization: `Bearer ${newLoginJson.data.token}` },
    });
    assert.equal(logsRes.status, 200);
    const logsJson = (await logsRes.json()) as { data: { auditLogs: unknown[] } };
    assert.equal(logsJson.data.auditLogs.length, 2);

    const clearRes = await fetch(`${srv1.baseUrl}/audit-logs`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${newLoginJson.data.token}` },
    });
    assert.equal(clearRes.status, 200);
    const clearJson = (await clearRes.json()) as {
      data: { auditLogs: Array<{ action: string }> };
    };
    assert.equal(clearJson.data.auditLogs.length, 1);
    assert.equal(clearJson.data.auditLogs[0]?.action, 'Audit Log Cleared');

    // 11. Logout revokes token in SQLite and persists across server restart
    const logoutRes = await fetch(`${srv1.baseUrl}/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${newLoginJson.data.token}` },
    });
    assert.equal(logoutRes.status, 200);

    const afterLogoutRes = await fetch(`${srv1.baseUrl}/session`, {
      headers: { Authorization: `Bearer ${newLoginJson.data.token}` },
    });
    assert.equal(afterLogoutRes.status, 401);

    await srv1.close();
    activeServers.pop();

    // Restart server pointing at the same MongoDB test database & secret
    const srv2 = await startAdminServer({}, { resetCollections: false });
    const afterRestartRevoked = await fetch(`${srv2.baseUrl}/session`, {
      headers: { Authorization: `Bearer ${newLoginJson.data.token}` },
    });
    assert.equal(afterRestartRevoked.status, 401);

    // Existing claimed account & config survived restart
    const srv2Login = await fetch(`${srv2.baseUrl}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@placely.dev', password: 'RotatedPassword2!' }),
    });
    assert.equal(srv2Login.status, 200);
  });

  it('enforces brute-force login rate limiting', async (t) => {
    const probe = await ensureMongoTestConnection();
    if (!probe.ready) {
      t.skip(probe.skipReason);
      return;
    }

    const srv = await startAdminServer({
      ADMIN_MAX_LOGIN_ATTEMPTS: '3',
      ADMIN_LOCK_WINDOW_MS: '60000',
    });

    await fetch(`${srv.baseUrl}/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@placely.dev', password: 'StrongPassword1!' }),
    });

    for (let i = 0; i < 3; i += 1) {
      const failRes = await fetch(`${srv.baseUrl}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'admin@placely.dev', password: 'WrongPassword!' }),
      });
      assert.equal(failRes.status, 401);
    }

    const lockedRes = await fetch(`${srv.baseUrl}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@placely.dev', password: 'StrongPassword1!' }),
    });
    assert.equal(lockedRes.status, 429);
    const lockedJson = (await lockedRes.json()) as {
      error: { code: string; details: { retryAfterSeconds: number } };
    };
    assert.equal(lockedJson.error.code, 'TOO_MANY_REQUESTS');
    assert.ok(lockedJson.error.details.retryAfterSeconds >= 1);
  });

  it('supports ADMIN_PASSCODE environment mode and blocks setup/password rotation', async (t) => {
    const probe = await ensureMongoTestConnection();
    if (!probe.ready) {
      t.skip(probe.skipReason);
      return;
    }

    const srv = await startAdminServer({
      ADMIN_PASSCODE: 'env-super-secret-passcode',
    });

    const statusJson = (await (await fetch(`${srv.baseUrl}/status`)).json()) as {
      data: { configuredViaEnv: boolean; needsSetup: boolean };
    };
    assert.equal(statusJson.data.configuredViaEnv, true);
    assert.equal(statusJson.data.needsSetup, false);

    const setupRes = await fetch(`${srv.baseUrl}/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@placely.dev', password: 'Password123!' }),
    });
    assert.equal(setupRes.status, 403);

    const badLogin = await fetch(`${srv.baseUrl}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@placely.dev', password: 'wrong-passcode' }),
    });
    assert.equal(badLogin.status, 401);

    const goodLogin = await fetch(`${srv.baseUrl}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@placely.dev', password: 'env-super-secret-passcode' }),
    });
    assert.equal(goodLogin.status, 200);
    const goodJson = (await goodLogin.json()) as { data: { token: string } };

    const rotateRes = await fetch(`${srv.baseUrl}/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${goodJson.data.token}`,
      },
      body: JSON.stringify({
        currentPassword: 'env-super-secret-passcode',
        newPassword: 'NewPassword123!',
      }),
    });
    assert.equal(rotateRes.status, 400);
  });

  it('serves HttpOnly cookie sessions with CSRF-protected mutations across modules', async (t) => {
    const probe = await ensureMongoTestConnection();
    if (!probe.ready) {
      t.skip(probe.skipReason);
      return;
    }

    const srv = await startAdminServer();

    const setupRes = await fetch(`${srv.baseUrl}/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'cookie-admin@placely.dev', password: 'CookieAdmin1!' }),
    });
    assert.equal(setupRes.status, 201);

    const setCookies = setupRes.headers.getSetCookie();
    const sessionCookieLine = setCookies.find((line) =>
      line.startsWith('placely_admin_session=')
    );
    assert.ok(sessionCookieLine, 'Expected an admin session Set-Cookie header.');
    assert.match(sessionCookieLine, /HttpOnly/i);
    assert.match(sessionCookieLine, /SameSite=Lax/i);
    assert.match(sessionCookieLine, /Path=\//i);

    const cookieToken = sessionCookieLine!.split(';')[0]!.split('=')[1]!;
    assert.ok(cookieToken.length > 0);
    const cookieHeader = `placely_admin_session=${cookieToken}`;

    // Cookie alone restores the admin session after a page refresh.
    const sessionRes = await fetch(`${srv.baseUrl}/session`, {
      headers: { Cookie: cookieHeader },
    });
    assert.equal(sessionRes.status, 200);
    const sessionJson = (await sessionRes.json()) as {
      data: { admin: { email: string } };
    };
    assert.equal(sessionJson.data.admin.email, 'cookie-admin@placely.dev');

    // Cookie also authorizes workspace/profile APIs via the shared auth middleware.
    const profileRes = await fetch(`${srv.baseUrl.replace('/admin', '')}/profile`, {
      headers: { Cookie: cookieHeader },
    });
    assert.equal(profileRes.status, 200);

    // Cookie-authenticated mutations require the CSRF header.
    const noCsrfRes = await fetch(`${srv.baseUrl}/config`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({ requireLoginOnLaunch: false }),
    });
    assert.equal(noCsrfRes.status, 403);

    const profileNoCsrfRes = await fetch(
      `${srv.baseUrl.replace('/admin', '')}/profile/reset`,
      {
        method: 'POST',
        headers: { Cookie: cookieHeader },
      }
    );
    assert.equal(profileNoCsrfRes.status, 403);

    // With the CSRF header, cookie-authenticated mutations succeed.
    const withCsrfRes = await fetch(`${srv.baseUrl}/config`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieHeader,
        'X-Placely-CSAF': '1',
      },
      body: JSON.stringify({ requireLoginOnLaunch: false }),
    });
    assert.equal(withCsrfRes.status, 200);

    const profileCsrfRes = await fetch(
      `${srv.baseUrl.replace('/admin', '')}/profile/reset`,
      {
        method: 'POST',
        headers: { Cookie: cookieHeader, 'X-Placely-CSAF': '1' },
      }
    );
    assert.equal(profileCsrfRes.status, 200);

    // Logout clears the cookie and revokes the session server-side.
    const logoutRes = await fetch(`${srv.baseUrl}/logout`, {
      method: 'POST',
      headers: { Cookie: cookieHeader, 'X-Placely-CSAF': '1' },
    });
    assert.equal(logoutRes.status, 200);
    const logoutCookies = logoutRes.headers.getSetCookie();
    assert.ok(
      logoutCookies.some((line) => line.startsWith('placely_admin_session=;')),
      'Expected logout to clear the admin session cookie.'
    );

    const revokedRes = await fetch(`${srv.baseUrl}/session`, {
      headers: { Cookie: cookieHeader },
    });
    assert.equal(revokedRes.status, 401);
  });
});
