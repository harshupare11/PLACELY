import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { DatabaseError } from '../common/errors.js';

export interface AppliedMigration {
  id: number;
  name: string;
  appliedAt: string;
}

export interface MigrationStatus {
  applied: AppliedMigration[];
  pending: string[];
}

export interface MigrationRunResult {
  appliedNow: string[];
  totalApplied: number;
}

function resolveDefaultMigrationsDir(): string {
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const localMigrationsDir = path.resolve(currentDir, 'migrations');
  if (fs.existsSync(localMigrationsDir)) {
    return localMigrationsDir;
  }
  const srcFallbackDir = path.resolve(currentDir, '../../src/database/migrations');
  if (fs.existsSync(srcFallbackDir)) {
    return srcFallbackDir;
  }
  return localMigrationsDir;
}

const DEFAULT_MIGRATIONS_DIR = resolveDefaultMigrationsDir();

/**
 * Ensures the internal migration tracking table exists.
 */
export function ensureMigrationsTable(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS _migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      applied_at TEXT NOT NULL
    );
  `);
}

function listSqlFiles(migrationsDir: string): string[] {
  if (!fs.existsSync(migrationsDir)) {
    return [];
  }
  return fs
    .readdirSync(migrationsDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.sql'))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));
}

/**
 * Returns applied and pending SQL migrations without modifying database state.
 */
export function getMigrationStatus(
  db: DatabaseSync,
  migrationsDir = DEFAULT_MIGRATIONS_DIR
): MigrationStatus {
  ensureMigrationsTable(db);

  const rows = db
    .prepare('SELECT id, name, applied_at FROM _migrations ORDER BY id ASC')
    .all() as Array<{ id: number; name: string; applied_at: string }>;

  const applied: AppliedMigration[] = rows.map((row) => ({
    id: row.id,
    name: row.name,
    appliedAt: row.applied_at,
  }));

  const appliedNames = new Set(applied.map((item) => item.name));
  const pending = listSqlFiles(migrationsDir).filter((file) => !appliedNames.has(file));

  return { applied, pending };
}

/**
 * Runs all pending SQL migrations sequentially inside transactions.
 */
export function runMigrations(
  db: DatabaseSync,
  migrationsDir = DEFAULT_MIGRATIONS_DIR
): MigrationRunResult {
  const status = getMigrationStatus(db, migrationsDir);
  const appliedNow: string[] = [];

  for (const fileName of status.pending) {
    const filePath = path.resolve(migrationsDir, fileName);
    const resolvedDir = path.resolve(migrationsDir);
    if (!filePath.startsWith(resolvedDir + path.sep)) {
      throw new DatabaseError(`Unsafe migration file path: "${fileName}"`);
    }

    const sql = fs.readFileSync(filePath, 'utf8');
    db.exec('BEGIN');
    try {
      if (sql.trim().length > 0) {
        db.exec(sql);
      }
      db.prepare('INSERT INTO _migrations (name, applied_at) VALUES (?, ?)').run(
        fileName,
        new Date().toISOString()
      );
      db.exec('COMMIT');
      appliedNow.push(fileName);
    } catch (err) {
      db.exec('ROLLBACK');
      throw new DatabaseError(`Migration "${fileName}" failed`, err);
    }
  }

  return {
    appliedNow,
    totalApplied: status.applied.length + appliedNow.length,
  };
}
