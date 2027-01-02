import 'dotenv/config';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import mongoose from 'mongoose';

const REQUIRED_SOURCE_TABLES = [
  'users',
  'user_profiles',
  'user_education',
  'user_skill_groups',
  'user_skills',
  'support_requests',
  'user_login_attempts',
  'user_revoked_tokens',
  'admin_accounts',
  'admin_config',
  'admin_audit_logs',
  'admin_login_attempts',
  'admin_revoked_tokens',
  'applications',
  'application_notes',
  'application_timeline',
  'application_checklist',
  'interviews',
  'resumes',
  'activities',
  'notifications',
];

const sourceOnly = process.argv.includes('--source-only');
const sourcePath = path.resolve(process.env.DATABASE_PATH || './data/placely.db');
const sqlite = new DatabaseSync(sourcePath, { readOnly: true });

let mongoConnected = false;

try {
  console.log('\n========== PLACELY MIGRATION PREFLIGHT ==========\n');
  console.log('SQLite source:', sourcePath);

  // 1. Check SQLite integrity.
  const integrity = sqlite.prepare('PRAGMA integrity_check').all();
  const integrityOk =
    integrity.length === 1 && integrity[0].integrity_check === 'ok';

  console.log(
    `[${integrityOk ? 'PASS' : 'FAIL'}] SQLite integrity:`,
    integrity.map((row) => row.integrity_check).join(', ')
  );

  // 2. Check SQLite foreign keys.
  const foreignKeyErrors = sqlite.prepare('PRAGMA foreign_key_check').all();

  console.log(
    `[${foreignKeyErrors.length === 0 ? 'PASS' : 'FAIL'}] SQLite foreign-key violations:`,
    foreignKeyErrors.length
  );

  // 3. Discover live tables and count every source record dynamically.
  const existingTables = new Set(
    sqlite
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'"
      )
      .all()
      .map((row) => row.name)
  );

  let allTablesPresent = true;
  let totalRecords = 0;

  console.log('\nSQLite source record counts (live snapshot):\n');

  for (const table of REQUIRED_SOURCE_TABLES) {
    if (!existingTables.has(table)) {
      allTablesPresent = false;
      console.log(`[FAIL] ${table.padEnd(26)} MISSING`);
      continue;
    }

    const result = sqlite
      .prepare(`SELECT COUNT(*) AS total FROM "${table}"`)
      .get();
    const actual = Number(result.total);
    totalRecords += actual;
    console.log(`[PASS] ${table.padEnd(26)} ${actual}`);
  }

  console.log('\nTotal SQLite domain records:', totalRecords);

  if (sourceOnly) {
    const passed = integrityOk && foreignKeyErrors.length === 0 && allTablesPresent;
    console.log('\n==============================================');
    console.log(
      passed
        ? 'SOURCE PREFLIGHT PASSED (MongoDB check skipped via --source-only)'
        : 'SOURCE PREFLIGHT FAILED'
    );
    console.log('==============================================\n');
    if (!passed) process.exitCode = 1;
  } else {
    // 4. Check MongoDB destination.
    const uri = process.env.MONGODB_URI;
    if (!uri) {
      throw new Error('MONGODB_URI is missing from .env');
    }

    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
    mongoConnected = true;

    const db = mongoose.connection.db;
    if (!db) {
      throw new Error('Connected MongoDB database handle is unavailable');
    }

    const collections = await db.listCollections().toArray();
    console.log(`\nMongoDB database: ${mongoose.connection.name}`);
    console.log('Existing MongoDB collections:', collections.length);

    for (const col of collections) {
      const count = await db.collection(col.name).countDocuments();
      console.log(`  - ${col.name.padEnd(26)} ${count} docs`);
    }

    const passed = integrityOk && foreignKeyErrors.length === 0 && allTablesPresent;
    console.log('\n==============================================');
    console.log(
      passed
        ? 'PREFLIGHT PASSED — SQLITE INTEGRITY & MONGODB REACHABILITY VERIFIED'
        : 'PREFLIGHT FAILED — DO NOT START MIGRATION'
    );
    console.log('==============================================\n');

    if (!passed) process.exitCode = 1;
  }
} catch (error) {
  console.error('\nPreflight failed:', error);
  process.exitCode = 1;
} finally {
  sqlite.close();

  if (mongoConnected) {
    await mongoose.disconnect();
  }
}
