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

afterEach(async () => {
  while (activeServers.length > 0) {
    const s = activeServers.pop()!;
    await s.close();
  }
});

after(async () => {
  await disconnectMongoTestConnection();
});

describe('ai module HTTP API', () => {
  it('reports disabled status and rejects prep generation without a configured key', async (t) => {
    const probe = await ensureMongoTestConnection();
    if (!probe.ready) {
      t.skip(probe.skipReason);
      return;
    }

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

