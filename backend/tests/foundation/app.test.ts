import assert from 'node:assert/strict';
import type http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, it } from 'node:test';
import { Router } from 'express';
import { createApp } from '../../src/app.js';
import { asyncHandler } from '../../src/common/async-handler.js';
import { BadRequestError } from '../../src/common/errors.js';
import { sendSuccess } from '../../src/common/http-response.js';
import { createLogger } from '../../src/common/logger.js';
import { loadConfig } from '../../src/config/env.js';
import type { MongoDatabaseClient } from '../../src/database/mongodb.js';

interface TestHarness {
  baseUrl: string;
  close: () => Promise<void>;
}

const activeHarnesses: TestHarness[] = [];

function createMockMongoClient(connected: boolean): MongoDatabaseClient {
  let state = connected;
  return {
    async connect(): Promise<void> {
      state = true;
    },
    isConnected(): boolean {
      return state;
    },
    async checkHealth() {
      if (!state) {
        return {
          status: 'down' as const,
          latencyMs: 0,
          engine: 'mongodb' as const,
          database: null,
          error: 'MongoDB client is not connected',
        };
      }
      return {
        status: 'up' as const,
        latencyMs: 1,
        engine: 'mongodb' as const,
        database: 'placely_test',
      };
    },
    async close(): Promise<void> {
      state = false;
    },
  };
}

async function startTestApp(options: {
  nodeEnv?: 'development' | 'test' | 'production';
  connectDb?: boolean;
  modules?: Array<{ prefix: string; router: Router }>;
} = {}): Promise<TestHarness> {
  const config = loadConfig(
    {
      NODE_ENV: options.nodeEnv ?? 'test',
      LOG_LEVEL: 'silent',
      MONGODB_URI: 'mongodb://127.0.0.1:27017/placely_test',
      API_PREFIX: '/api/v1',
      CORS_ORIGIN: 'http://localhost:3000',
    },
    { loadDotEnv: false }
  );
  const logger = createLogger({ level: config.logLevel });
  const mongoClient = createMockMongoClient(options.connectDb !== false);

  const app = createApp({
    config,
    logger,
    mongoClient,
    modules: options.modules,
  });

  const server = await new Promise<http.Server>((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });

  const address = server.address() as AddressInfo;
  const harness: TestHarness = {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: async () => {
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
      await mongoClient.close();
    },
  };

  activeHarnesses.push(harness);
  return harness;
}

afterEach(async () => {
  while (activeHarnesses.length > 0) {
    const harness = activeHarnesses.pop()!;
    await harness.close();
  }
});

describe('app foundation & HTTP endpoints', () => {
  it('responds 200 on GET /health and GET /api/v1/health with standard envelope and requestId', async () => {
    const { baseUrl } = await startTestApp();

    for (const route of ['/health', '/api/v1/health']) {
      const response = await fetch(`${baseUrl}${route}`);
      assert.equal(response.status, 200);
      const requestId = response.headers.get('x-request-id');
      assert.ok(requestId && requestId.length > 0);

      const body = (await response.json()) as {
        success: boolean;
        data: {
          status: string;
          service: string;
          database: { status: string; engine: string; database: string };
        };
        meta: { requestId: string };
      };

      assert.equal(body.success, true);
      assert.equal(body.data.status, 'ok');
      assert.equal(body.data.service, 'placely-backend');
      assert.equal(body.data.database.status, 'up');
      assert.equal(body.data.database.engine, 'mongodb');
      assert.equal(body.data.database.database, 'placely_test');
      assert.equal(body.meta.requestId, requestId);
    }
  });

  it('responds 503 with SERVICE_UNAVAILABLE error envelope when database is disconnected', async () => {
    const { baseUrl } = await startTestApp({ connectDb: false });

    const response = await fetch(`${baseUrl}/api/v1/health`);
    assert.equal(response.status, 503);

    const body = (await response.json()) as {
      success: boolean;
      error: {
        code: string;
        message: string;
        details: { health: { status: string; database: { status: string } } };
      };
    };

    assert.equal(body.success, false);
    assert.equal(body.error.code, 'SERVICE_UNAVAILABLE');
    assert.equal(body.error.details.health.status, 'degraded');
    assert.equal(body.error.details.health.database.status, 'down');
  });

  it('returns 404 in common error format for unknown routes', async () => {
    const { baseUrl } = await startTestApp();

    const response = await fetch(`${baseUrl}/api/v1/does-not-exist`, {
      headers: { 'x-request-id': 'req-missing-1' },
    });
    assert.equal(response.status, 404);
    assert.equal(response.headers.get('x-request-id'), 'req-missing-1');

    const body = (await response.json()) as {
      success: boolean;
      error: { code: string; message: string; requestId: string };
    };

    assert.equal(body.success, false);
    assert.equal(body.error.code, 'NOT_FOUND');
    assert.equal(body.error.requestId, 'req-missing-1');
    assert.match(body.error.message, /GET \/api\/v1\/does-not-exist/);
  });

  it('handles mounted module routes, operational errors, async rejections, and malformed JSON', async () => {
    const probeRouter = Router();
    probeRouter.get('/ok', (_req, res) => {
      sendSuccess(res, { ok: true });
    });
    probeRouter.get('/bad', () => {
      throw new BadRequestError('Invalid probe parameter', { field: 'limit' });
    });
    probeRouter.get(
      '/boom',
      asyncHandler(async () => {
        throw new Error('Sensitive internal failure');
      })
    );
    probeRouter.post('/echo', (req, res) => {
      sendSuccess(res, req.body);
    });

    const prodHarness = await startTestApp({
      nodeEnv: 'production',
      modules: [{ prefix: 'probe', router: probeRouter }],
    });

    const okRes = await fetch(`${prodHarness.baseUrl}/api/v1/probe/ok`);
    assert.equal(okRes.status, 200);
    const okJson = (await okRes.json()) as { success: boolean; data: { ok: boolean } };
    assert.equal(okJson.success, true);
    assert.equal(okJson.data.ok, true);

    const badRes = await fetch(`${prodHarness.baseUrl}/api/v1/probe/bad`);
    assert.equal(badRes.status, 400);
    const badJson = (await badRes.json()) as {
      success: boolean;
      error: { code: string; message: string; details: { field: string } };
    };
    assert.equal(badJson.success, false);
    assert.equal(badJson.error.code, 'BAD_REQUEST');
    assert.deepEqual(badJson.error.details, { field: 'limit' });

    const boomRes = await fetch(`${prodHarness.baseUrl}/api/v1/probe/boom`);
    assert.equal(boomRes.status, 500);
    const boomJson = (await boomRes.json()) as {
      success: boolean;
      error: { code: string; message: string };
    };
    assert.equal(boomJson.success, false);
    assert.equal(boomJson.error.code, 'INTERNAL_ERROR');
    assert.equal(boomJson.error.message, 'An unexpected internal error occurred');

    const malformedRes = await fetch(`${prodHarness.baseUrl}/api/v1/probe/echo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"broken": ',
    });
    assert.equal(malformedRes.status, 400);
    const malformedJson = (await malformedRes.json()) as {
      success: boolean;
      error: { code: string; message: string };
    };
    assert.equal(malformedJson.success, false);
    assert.equal(malformedJson.error.code, 'BAD_REQUEST');
  });

  it('sets CORS headers for configured origins and handles OPTIONS preflight', async () => {
    const { baseUrl } = await startTestApp();

    const preflight = await fetch(`${baseUrl}/api/v1/health`, {
      method: 'OPTIONS',
      headers: { Origin: 'http://localhost:3000' },
    });

    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('access-control-allow-origin'), 'http://localhost:3000');
  });
});
