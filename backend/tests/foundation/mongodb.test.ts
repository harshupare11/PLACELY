import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createMongoDatabaseClient } from '../../src/database/mongodb.js';
import { ensureMongoTestConnection, disconnectMongoTestConnection } from '../helpers/mongo-test-harness.js';

describe('MongoDB client foundation', () => {
  it('starts disconnected, reports down health, and rejects missing URI', async () => {
    const client = createMongoDatabaseClient();

    assert.equal(client.isConnected(), false);
    const downHealth = await client.checkHealth();
    assert.equal(downHealth.status, 'down');
    assert.equal(downHealth.engine, 'mongodb');
    assert.equal(downHealth.database, null);

    await assert.rejects(() => client.connect('   '), /MONGODB_URI/);
    await client.close();
  });

  it('verifies live MongoDB connectivity and ping health when MONGODB_TEST_URI is available', async (t) => {
    const probe = await ensureMongoTestConnection();
    if (!probe.ready) {
      t.skip(probe.skipReason);
      return;
    }

    const client = createMongoDatabaseClient();
    await client.connect(probe.uri);
    assert.equal(client.isConnected(), true);

    const health = await client.checkHealth();
    assert.equal(health.status, 'up');
    assert.equal(health.engine, 'mongodb');
    assert.ok(health.latencyMs >= 0);

    await disconnectMongoTestConnection();
  });
});
