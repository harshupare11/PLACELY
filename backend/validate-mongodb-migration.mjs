import 'dotenv/config';
import assert from 'node:assert/strict';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import mongoose from 'mongoose';

const sourcePath = path.resolve(process.env.DATABASE_PATH || './data/placely.db');
const mongoUri = (process.env.MONGODB_URI ?? '').trim();

const TABLE_TO_COLLECTION_MAP = [
  ['users', 'users'],
  ['support_requests', 'support_requests'],
  ['user_login_attempts', 'user_login_attempts'],
  ['user_revoked_tokens', 'user_revoked_tokens'],
  ['admin_accounts', 'admin_accounts'],
  ['admin_config', 'admin_configs'],
  ['admin_audit_logs', 'admin_audit_logs'],
  ['admin_login_attempts', 'admin_login_attempts'],
  ['admin_revoked_tokens', 'admin_revoked_tokens'],
  ['applications', 'applications'],
  ['interviews', 'interviews'],
  ['resumes', 'resumes'],
  ['activities', 'activities'],
  ['notifications', 'notifications'],
];

function countSqlite(db, table) {
  return Number(db.prepare(`SELECT COUNT(*) AS count FROM "${table}"`).get().count);
}

async function main() {
  const sqlite = new DatabaseSync(sourcePath, { readOnly: true });
  let connected = false;

  try {
    console.log('\n========== PHASE 6: SQLITE vs MONGODB VALIDATION ==========\n');

    if (!mongoUri) {
      throw new Error('MONGODB_URI is missing from backend/.env');
    }

    await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 10000 });
    connected = true;
    const mongoDb = mongoose.connection.db;
    assert.ok(mongoDb, 'MongoDB database handle unavailable');

    const failures = [];

    // 1. Collection & embedded record counts
    for (const [sqlTable, mongoCollection] of TABLE_TO_COLLECTION_MAP) {
      const sqlCount = countSqlite(sqlite, sqlTable);
      const mongoCount = await mongoDb.collection(mongoCollection).countDocuments();
      if (sqlCount !== mongoCount) {
        failures.push(`Count mismatch: ${sqlTable}=${sqlCount} vs ${mongoCollection}=${mongoCount}`);
      } else {
        console.log(`[PASS] ${sqlTable.padEnd(24)} <-> ${mongoCollection.padEnd(22)} (${sqlCount})`);
      }
    }

    const usersDocs = await mongoDb.collection('users').find({}).toArray();
    const appsDocs = await mongoDb.collection('applications').find({}).toArray();
    const interviewDocs = await mongoDb.collection('interviews').find({}).toArray();
    const resumeDocs = await mongoDb.collection('resumes').find({}).toArray();

    const embeddedEdu = usersDocs.reduce((acc, u) => acc + (u.education?.length ?? 0), 0);
    const embeddedGroups = usersDocs.reduce((acc, u) => acc + (u.skillGroups?.length ?? 0), 0);
    const embeddedSkills = usersDocs.reduce(
      (acc, u) => acc + (u.skillGroups ?? []).reduce((s, g) => s + (g.skills?.length ?? 0), 0),
      0
    );
    const embeddedNotes = appsDocs.reduce((acc, a) => acc + (a.notesList?.length ?? 0), 0);
    const embeddedTimeline = appsDocs.reduce((acc, a) => acc + (a.timeline?.length ?? 0), 0);
    const embeddedChecklist = appsDocs.reduce((acc, a) => acc + (a.checklist?.length ?? 0), 0);

    const embeddedChecks = [
      ['user_education', countSqlite(sqlite, 'user_education'), embeddedEdu],
      ['user_skill_groups', countSqlite(sqlite, 'user_skill_groups'), embeddedGroups],
      ['user_skills', countSqlite(sqlite, 'user_skills'), embeddedSkills],
      ['application_notes', countSqlite(sqlite, 'application_notes'), embeddedNotes],
      ['application_timeline', countSqlite(sqlite, 'application_timeline'), embeddedTimeline],
      ['application_checklist', countSqlite(sqlite, 'application_checklist'), embeddedChecklist],
    ];

    for (const [label, sqlVal, mongoVal] of embeddedChecks) {
      if (sqlVal !== mongoVal) {
        failures.push(`Embedded count mismatch: ${label} SQL=${sqlVal} Mongo=${mongoVal}`);
      } else {
        console.log(`[PASS] embedded ${label.padEnd(22)} (${mongoVal})`);
      }
    }

    // 2. Relationship integrity
    const userIdSet = new Set(usersDocs.map((u) => u._id));
    const appIdSet = new Set(appsDocs.map((a) => a._id));
    const resumeIdSet = new Set(resumeDocs.map((r) => r._id));

    for (const app of appsDocs) {
      if (!userIdSet.has(app.userId)) {
        failures.push(`Orphan application ${app._id}: missing userId=${app.userId}`);
      }
      if (app.attachedResumeId && !resumeIdSet.has(app.attachedResumeId)) {
        failures.push(`Application ${app._id}: dangling attachedResumeId=${app.attachedResumeId}`);
      }
    }

    for (const iv of interviewDocs) {
      if (!userIdSet.has(iv.userId)) {
        failures.push(`Orphan interview ${iv._id}: missing userId=${iv.userId}`);
      }
      if (!appIdSet.has(iv.applicationId)) {
        failures.push(`Orphan interview ${iv._id}: missing applicationId=${iv.applicationId}`);
      }
    }

    // 3. Unique constraints & ID counter check
    const userEmails = usersDocs.map((u) => String(u.email).toLowerCase());
    if (new Set(userEmails).size !== userEmails.length) {
      failures.push('Duplicate emails detected in users collection');
    }

    const counterDoc = await mongoDb.collection('sequence_counters').findOne({ _id: 'users' });
    const maxUserId = usersDocs.reduce((m, u) => Math.max(m, Number(u._id)), 0);
    if (!counterDoc || Number(counterDoc.seq) < maxUserId) {
      failures.push(`sequence_counters.users missing or behind maxUserId=${maxUserId}`);
    } else {
      console.log(`[PASS] sequence_counters.users = ${counterDoc.seq}`);
    }

    // 4. Business calculation parity (user #1 pipeline stats & primary resume count)
    const sqlPipeline = sqlite
      .prepare('SELECT status, COUNT(*) AS cnt FROM applications WHERE user_id = 1 GROUP BY status')
      .all();
    const mongoPipeline = await mongoDb
      .collection('applications')
      .aggregate([
        { $match: { userId: 1 } },
        { $group: { _id: '$status', cnt: { $sum: 1 } } },
      ])
      .toArray();

    const sqlStatusMap = Object.fromEntries(sqlPipeline.map((r) => [r.status, Number(r.cnt)]));
    const mongoStatusMap = Object.fromEntries(mongoPipeline.map((r) => [r._id, Number(r.cnt)]));
    for (const status of ['Applied', 'Shortlisted', 'Interview', 'Selected', 'Rejected']) {
      const a = sqlStatusMap[status] ?? 0;
      const b = mongoStatusMap[status] ?? 0;
      if (a !== b) {
        failures.push(`Pipeline stat mismatch for user 1 (${status}): SQL=${a} Mongo=${b}`);
      }
    }

    const primaryResumesForUser1 = resumeDocs.filter((r) => r.userId === 1 && r.isPrimary).length;
    if (resumeDocs.some((r) => r.userId === 1) && primaryResumesForUser1 !== 1) {
      failures.push(`Expected 1 primary resume for user 1, found ${primaryResumesForUser1}`);
    }

    if (failures.length > 0) {
      console.error('\n[FAIL] Validation errors detected:\n- ' + failures.join('\n- '));
      process.exitCode = 1;
      return;
    }

    console.log('\n[PASS] ALL PHASE 6 VALIDATION CHECKS SUCCEEDED');
  } finally {
    sqlite.close();
    if (connected) {
      await mongoose.disconnect();
    }
  }
}

await main().catch((err) => {
  console.error('\nValidation failed:', err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
