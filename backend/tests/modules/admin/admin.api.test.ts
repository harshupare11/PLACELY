import assert from 'node:assert/strict';
import fs from 'node:fs';
import type http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';
import { createApp } from '../../../src/app.js';
import { createLogger } from '../../../src/common/logger.js';
import { loadConfig } from '../../../src/config/env.js';
import { createDatabaseClient } from '../../../src/database/client.js';
import { runMigrations } from '../../../src/database/migrator.js';

interface AdminTestServer {
  baseUrl: string;
  dbClient: ReturnType<typeof createDatabaseClient>;
  close: () => Promise<void>;
}

const activeServers: AdminTestServer[] = [];
const tempDirs: string[] = [];

async function startAdminServer(overrides: Record<string, string> = {}): Promise<AdminTestServer> {
  const config = loadConfig(
    {
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      DATABASE_PATH: ':memory:',
      API_PREFIX: '/api/v1',
      ADMIN_SESSION_SECRET: 'test-session-secret-0123456789abcdef',
      ...overrides,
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

  const instance: AdminTestServer = {
    baseUrl: `http://127.0.0.1:${address.port}/api/v1/admin`,
    dbClient,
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
    const server = activeServers.pop()!;
    await server.close();
  }
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('admin module HTTP API', () => {
  it('supports full setup, session, config update, password rotation, audit logs, and persistent logout', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'placely-admin-api-'));
    tempDirs.push(tmpDir);
    const dbPath = path.join(tmpDir, 'admin.db');

    const srv1 = await startAdminServer({ DATABASE_PATH: dbPath });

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

    const storedAccount = srv1.dbClient
      .getConnection()
      .prepare('SELECT email, password_hash, salt FROM admin_accounts WHERE id = 1')
      .get() as { email: string; password_hash: string; salt: string };
    assert.equal(storedAccount.email, 'admin@placely.dev');
    assert.notEqual(storedAccount.password_hash, 'InitialPassword1!');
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

    // Restart server pointing at same SQLite file & secret
    const srv2 = await startAdminServer({ DATABASE_PATH: dbPath });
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

  it('enforces brute-force login rate limiting', async () => {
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

  it('supports ADMIN_PASSCODE environment mode and blocks setup/password rotation', async () => {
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
});
