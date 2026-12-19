import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DatabaseError } from '../common/errors.js';
import type { DatabaseHealth } from '../common/types.js';

export interface DatabaseClient {
  readonly path: string;
  connect(): DatabaseSync;
  getConnection(): DatabaseSync;
  isConnected(): boolean;
  checkHealth(): DatabaseHealth;
  close(): void;
}

/**
 * Creates a centralized SQLite connection manager backed by Node's built-in node:sqlite.
 */
export function createDatabaseClient(databasePath: string): DatabaseClient {
  let connection: DatabaseSync | null = null;

  const connect = (): DatabaseSync => {
    if (connection) {
      return connection;
    }

    try {
      if (databasePath !== ':memory:') {
        const parentDir = path.dirname(databasePath);
        if (!fs.existsSync(parentDir)) {
          fs.mkdirSync(parentDir, { recursive: true });
        }
      }

      const db = new DatabaseSync(databasePath);
      db.exec('PRAGMA foreign_keys = ON;');
      db.exec('PRAGMA busy_timeout = 5000;');
      if (databasePath !== ':memory:') {
        db.exec('PRAGMA journal_mode = WAL;');
      }

      connection = db;
      return db;
    } catch (err) {
      throw new DatabaseError(`Failed to initialize SQLite database at "${databasePath}"`, err);
    }
  };

  const getConnection = (): DatabaseSync => {
    if (!connection) {
      throw new DatabaseError('Database connection is not initialized');
    }
    return connection;
  };

  const isConnected = (): boolean => connection !== null;

  const checkHealth = (): DatabaseHealth => {
    const start = performance.now();
    if (!connection) {
      return {
        status: 'down',
        latencyMs: Math.round((performance.now() - start) * 100) / 100,
        error: 'Database connection is not initialized',
      };
    }

    try {
      connection.prepare('SELECT 1 AS ok').get();
      const migrationTable = connection
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = '_migrations'")
        .get() as { name?: string } | undefined;

      let appliedMigrations = 0;
      if (migrationTable?.name === '_migrations') {
        const row = connection.prepare('SELECT COUNT(*) AS count FROM _migrations').get() as
          | { count?: number }
          | undefined;
        appliedMigrations = Number(row?.count ?? 0);
      }

      return {
        status: 'up',
        latencyMs: Math.round((performance.now() - start) * 100) / 100,
        appliedMigrations,
      };
    } catch (err) {
      return {
        status: 'down',
        latencyMs: Math.round((performance.now() - start) * 100) / 100,
        error: err instanceof Error ? err.message : 'Database health query failed',
      };
    }
  };

  const close = (): void => {
    if (!connection) {
      return;
    }
    try {
      connection.close();
    } finally {
      connection = null;
    }
  };

  return {
    path: databasePath,
    connect,
    getConnection,
    isConnected,
    checkHealth,
    close,
  };
}
