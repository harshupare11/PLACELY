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

describe('resumes module HTTP API + Module 3 integrity', () => {
  it('supports upload, content download, primary promotion, deletion, and reset', async (t) => {
    const probe = await ensureMongoTestConnection();
    if (!probe.ready) {
      t.skip(probe.skipReason);
      return;
    }

    const srv = await startServer();
    await disableLaunchGate(srv.apiUrl);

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

  it('enforces multi-user isolation for resumes', async (t) => {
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

