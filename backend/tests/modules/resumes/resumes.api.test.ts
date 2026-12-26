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

describe('resumes module HTTP API + Module 3 integrity', () => {
  it('supports upload, content download, primary promotion, deletion, and reset', async () => {
    const srv = await startServer();

    const initialRes = await fetch(`${srv.apiUrl}/resumes`);
    assert.equal(initialRes.status, 200);
    const initialJson = (await initialRes.json()) as {
      data: { resumes: Array<{ id: string; isPrimary: boolean; hasFile: boolean }> };
    };
    assert.equal(initialJson.data.resumes.length, 3);
    assert.equal(initialJson.data.resumes[0]?.id, 'res-1');
    assert.equal(initialJson.data.resumes[0]?.isPrimary, true);
    assert.equal(initialJson.data.resumes.every((r) => r.hasFile === false), true);

    const uploadRes = await fetch(`${srv.apiUrl}/resumes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: 'Staff Frontend Resume.pdf',
        targetRole: 'Targeted for Staff Frontend Roles',
        fileSizeLabel: '1.2 MB',
        dataUrl: 'data:application/pdf;base64,JVBERi0xLjQK',
      }),
    });
    assert.equal(uploadRes.status, 201);
    const uploadJson = (await uploadRes.json()) as {
      data: { resume: { id: string; fileName: string; hasFile: boolean; isPrimary: boolean } };
    };
    const uploadedId = uploadJson.data.resume.id;
    assert.equal(uploadJson.data.resume.fileName, 'Staff Frontend Resume.pdf');
    assert.equal(uploadJson.data.resume.hasFile, true);
    assert.equal(uploadJson.data.resume.isPrimary, false);

    const badExtensionRes = await fetch(`${srv.apiUrl}/resumes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileName: 'malware.exe' }),
    });
    assert.equal(badExtensionRes.status, 400);

    const badDataUrlRes = await fetch(`${srv.apiUrl}/resumes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileName: 'evil.pdf', dataUrl: 'http://evil.example/x' }),
    });
    assert.equal(badDataUrlRes.status, 400);

    const contentRes = await fetch(`${srv.apiUrl}/resumes/${uploadedId}/content`);
    assert.equal(contentRes.status, 200);
    const contentJson = (await contentRes.json()) as {
      data: { resume: { fileName: string; dataUrl: string | null } };
    };
    assert.equal(contentJson.data.resume.fileName, 'Staff Frontend Resume.pdf');
    assert.equal(contentJson.data.resume.dataUrl, 'data:application/pdf;base64,JVBERi0xLjQK');

    const promoteRes = await fetch(`${srv.apiUrl}/resumes/${uploadedId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isPrimary: true }),
    });
    assert.equal(promoteRes.status, 200);
    const promoteJson = (await promoteRes.json()) as {
      data: { resumes: Array<{ id: string; isPrimary: boolean }> };
    };
    assert.equal(promoteJson.data.resumes.length, 4);
    assert.equal(
      promoteJson.data.resumes.find((r) => r.id === uploadedId)?.isPrimary,
      true
    );
    assert.equal(promoteJson.data.resumes.find((r) => r.id === 'res-1')?.isPrimary, false);

    const invalidPromoteRes = await fetch(`${srv.apiUrl}/resumes/${uploadedId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isPrimary: false }),
    });
    assert.equal(invalidPromoteRes.status, 400);

    const attachRes = await fetch(`${srv.apiUrl}/applications/app-1`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ attachedResumeId: uploadedId }),
    });
    assert.equal(attachRes.status, 200);

    const deleteRes = await fetch(`${srv.apiUrl}/resumes/${uploadedId}`, {
      method: 'DELETE',
    });
    assert.equal(deleteRes.status, 200);
    const deleteJson = (await deleteRes.json()) as {
      data: { resumes: Array<{ id: string; isPrimary: boolean }> };
    };
    assert.equal(deleteJson.data.resumes.length, 3);
    assert.equal(deleteJson.data.resumes.filter((r) => r.isPrimary).length, 1);

    const appAfterDelete = await fetch(`${srv.apiUrl}/applications/app-1`);
    const appAfterDeleteJson = (await appAfterDelete.json()) as {
      data: { application: { attachedResumeId?: string } };
    };
    assert.equal(appAfterDeleteJson.data.application.attachedResumeId, undefined);

    const resetRes = await fetch(`${srv.apiUrl}/resumes/reset`, { method: 'POST' });
    assert.equal(resetRes.status, 200);
    const resetJson = (await resetRes.json()) as {
      data: { resumes: Array<{ id: string; isPrimary: boolean }> };
    };
    assert.equal(resetJson.data.resumes.length, 3);
    assert.equal(resetJson.data.resumes.find((r) => r.id === 'res-1')?.isPrimary, true);
  });

  it('enforces multi-user isolation for resumes', async () => {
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

    const emptyListRes = await fetch(`${srv.apiUrl}/resumes`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    const emptyListJson = (await emptyListRes.json()) as {
      data: { resumes: unknown[] };
    };
    assert.equal(emptyListJson.data.resumes.length, 0);

    const userUploadRes = await fetch(`${srv.apiUrl}/resumes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userToken}`,
      },
      body: JSON.stringify({ fileName: 'User Two Resume.pdf', fileSizeLabel: '0.5 MB' }),
    });
    assert.equal(userUploadRes.status, 201);

    assert.equal(
      (
        await fetch(`${srv.apiUrl}/resumes/res-1`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${userToken}` },
        })
      ).status,
      404
    );

    assert.equal(
      (
        await fetch(`${srv.apiUrl}/resumes?userId=1`, {
          headers: { Authorization: `Bearer ${userToken}` },
        })
      ).status,
      403
    );
  });
});

