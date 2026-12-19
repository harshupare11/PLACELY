import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { DatabaseError } from '../../src/common/errors.js';
import { createDatabaseClient } from '../../src/database/client.js';
import { getMigrationStatus, runMigrations } from '../../src/database/migrator.js';

describe('database foundation', () => {
  it('throws DatabaseError when requesting connection before connect()', () => {
    const dbClient = createDatabaseClient(':memory:');
    assert.equal(dbClient.isConnected(), false);
    assert.throws(() => dbClient.getConnection(), DatabaseError);

    const health = dbClient.checkHealth();
    assert.equal(health.status, 'down');
  });

  it('connects to :memory: database, reports health up, and closes cleanly', () => {
    const dbClient = createDatabaseClient(':memory:');
    const db = dbClient.connect();
    assert.equal(dbClient.isConnected(), true);
    assert.ok(db);

    const health = dbClient.checkHealth();
    assert.equal(health.status, 'up');
    assert.equal(typeof health.latencyMs, 'number');

    dbClient.close();
    assert.equal(dbClient.isConnected(), false);
    assert.equal(dbClient.checkHealth().status, 'down');
  });

  it('creates file-backed SQLite database directory and runs migrations idempotently', () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'placely-db-test-'));
    const dbPath = path.join(tmpRoot, 'nested', 'test.db');
    const migrationsDir = path.join(tmpRoot, 'migrations');
    fs.mkdirSync(migrationsDir, { recursive: true });

    fs.writeFileSync(
      path.join(migrationsDir, '0001_create_probe.sql'),
      'CREATE TABLE _foundation_probe (id INTEGER PRIMARY KEY, label TEXT NOT NULL);'
    );
    fs.writeFileSync(
      path.join(migrationsDir, '0002_seed_probe.sql'),
      "INSERT INTO _foundation_probe (label) VALUES ('ok');"
    );

    const dbClient = createDatabaseClient(dbPath);
    try {
      const db = dbClient.connect();

      const before = getMigrationStatus(db, migrationsDir);
      assert.equal(before.applied.length, 0);
      assert.deepEqual(before.pending, ['0001_create_probe.sql', '0002_seed_probe.sql']);

      const firstRun = runMigrations(db, migrationsDir);
      assert.deepEqual(firstRun.appliedNow, ['0001_create_probe.sql', '0002_seed_probe.sql']);
      assert.equal(firstRun.totalApplied, 2);

      const secondRun = runMigrations(db, migrationsDir);
      assert.deepEqual(secondRun.appliedNow, []);
      assert.equal(secondRun.totalApplied, 2);

      const health = dbClient.checkHealth();
      assert.equal(health.status, 'up');
      assert.equal(health.appliedMigrations, 2);
    } finally {
      dbClient.close();
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('rolls back failed migration without recording it in _migrations', () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'placely-db-rollback-'));
    const migrationsDir = path.join(tmpRoot, 'migrations');
    fs.mkdirSync(migrationsDir, { recursive: true });

    fs.writeFileSync(
      path.join(migrationsDir, '0001_broken.sql'),
      'CREATE TABLE valid_before_fail (id INTEGER PRIMARY KEY); INVALID SQL SYNTAX HERE;'
    );

    const dbClient = createDatabaseClient(':memory:');
    try {
      const db = dbClient.connect();

      assert.throws(() => runMigrations(db, migrationsDir), DatabaseError);

      const status = getMigrationStatus(db, migrationsDir);
      assert.equal(status.applied.length, 0);
      assert.deepEqual(status.pending, ['0001_broken.sql']);

      const table = db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'valid_before_fail'")
        .get();
      assert.equal(table, undefined);
    } finally {
      dbClient.close();
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });
});
