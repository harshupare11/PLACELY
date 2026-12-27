import 'dotenv/config';
import { DatabaseSync } from 'node:sqlite';
import mongoose from 'mongoose';

const expectedCounts = {
  users: 2,
  user_profiles: 2,
  user_education: 2,
  user_skill_groups: 3,
  user_skills: 11,
  support_requests: 0,
  user_login_attempts: 1,
  user_revoked_tokens: 0,
  admin_accounts: 1,
  admin_config: 1,
  admin_audit_logs: 7,
  admin_login_attempts: 0,
  admin_revoked_tokens: 0,
  applications: 12,
  application_notes: 8,
  application_timeline: 26,
  application_checklist: 13,
  interviews: 5,
  resumes: 3,
  activities: 6,
  notifications: 4,
};

const sqlite = new DatabaseSync('./data/placely.db', {
  readOnly: true,
});

let mongoConnected = false;

try {
  console.log('\n========== PLACELY MIGRATION PREFLIGHT ==========\n');

  // 1. Check SQLite integrity.
  const integrity = sqlite.prepare('PRAGMA integrity_check').all();
  const integrityOk =
    integrity.length === 1 && integrity[0].integrity_check === 'ok';

  console.log(
    `[${integrityOk ? 'PASS' : 'FAIL'}] SQLite integrity:`,
    integrity.map(row => row.integrity_check).join(', ')
  );

  // 2. Check SQLite foreign keys.
  const foreignKeyErrors = sqlite
    .prepare('PRAGMA foreign_key_check')
    .all();

  console.log(
    `[${foreignKeyErrors.length === 0 ? 'PASS' : 'FAIL'}] SQLite foreign-key violations:`,
    foreignKeyErrors.length
  );

  // 3. Verify all source record counts.
  let countsMatch = true;
  let totalRecords = 0;

  console.log('\nSQLite source record counts:\n');

  for (const [table, expected] of Object.entries(expectedCounts)) {
    const result = sqlite
      .prepare(`SELECT COUNT(*) AS total FROM "${table}"`)
      .get();

    const actual = result.total;
    const matches = actual === expected;

    if (!matches) countsMatch = false;

    totalRecords += actual;

    console.log(
      `[${matches ? 'PASS' : 'FAIL'}] ${table.padEnd(26)} ${actual} (expected ${expected})`
    );
  }

  console.log('\nTotal source records:', totalRecords);

  // 4. Check MongoDB destination.
  const uri = process.env.MONGODB_URI;

  if (!uri) {
    throw new Error('MONGODB_URI is missing from .env');
  }

  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000,
  });

  mongoConnected = true;

  const db = mongoose.connection.db;

  if (!db || mongoose.connection.name !== 'placely') {
    throw new Error('Connected MongoDB database is not placely');
  }

  const collections = await db.listCollections().toArray();

  console.log('\nMongoDB destination collections:', collections.length);

  const destinationEmpty = collections.length === 0;

  console.log(
    `[${destinationEmpty ? 'PASS' : 'FAIL'}] MongoDB destination is empty`
  );

  // 5. Final result.
  const passed =
    integrityOk &&
    foreignKeyErrors.length === 0 &&
    countsMatch &&
    destinationEmpty &&
    totalRecords === 107;

  console.log('\n==============================================');
  console.log(
    passed
      ? 'PREFLIGHT PASSED — SAFE TO PREPARE MIGRATION'
      : 'PREFLIGHT FAILED — DO NOT START MIGRATION'
  );
  console.log('==============================================\n');

  if (!passed) process.exitCode = 1;

} catch (error) {
  console.error('\nPreflight failed:', error);
  process.exitCode = 1;
} finally {
  sqlite.close();

  if (mongoConnected) {
    await mongoose.disconnect();
  }
}
