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

describe('ai module HTTP API', () => {
  it('reports disabled status and rejects prep generation without a configured key', async () => {
    const srv = await startServer();

    const statusRes = await fetch(`${srv.apiUrl}/ai/status`);
    assert.equal(statusRes.status, 200);
    const statusJson = (await statusRes.json()) as {
      data: { ai: { enabled: boolean; model: string } };
    };
    assert.equal(statusJson.data.ai.enabled, false);
    assert.equal(statusJson.data.ai.model, 'gemini-2.5-flash');

    const prepRes = await fetch(`${srv.apiUrl}/ai/interview-prep`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ applicationId: 'app-1', roundType: 'Technical' }),
    });
    assert.equal(prepRes.status, 503);
    const prepJson = (await prepRes.json()) as {
      error: { code: string; details?: { reason?: string } };
    };
    assert.equal(prepJson.error.code, 'SERVICE_UNAVAILABLE');
    assert.equal(prepJson.error.details?.reason, 'AI_DISABLED');

    assert.equal(
      (
        await fetch(`${srv.apiUrl}/ai/interview-prep`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ applicationId: 'app-1', roundType: 'Bogus' }),
        })
      ).status,
      400
    );

    assert.equal(
      (
        await fetch(`${srv.apiUrl}/ai/interview-prep`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ roundType: 'Technical' }),
        })
      ).status,
      400
    );
  });
});

