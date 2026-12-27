
import 'dotenv/config';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import mongoose from 'mongoose';

const EXPECTED_SOURCE_COUNTS = {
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

const EXPECTED_DESTINATION_COUNTS = {
  users: 2,
  support_requests: 0,
  user_login_attempts: 1,
  user_revoked_tokens: 0,
  admin_accounts: 1,
  admin_configs: 1,
  admin_audit_logs: 7,
  admin_login_attempts: 0,
  admin_revoked_tokens: 0,
  applications: 12,
  interviews: 5,
  resumes: 3,
  activities: 6,
  notifications: 4,
};

const ENUMS = {
  activity: ['offer', 'interview', 'applied', 'resume', 'status'],
  application: ['Applied', 'Shortlisted', 'Interview', 'Selected', 'Rejected'],
  interviewRound: ['Technical', 'HR / Culture', 'Assessment', 'Portfolio Review'],
  interviewFormat: ['Video', 'In-person', 'Take-home'],
  interviewAction: ['join', 'directions', 'portal'],
  reminderLeadTime: [
    '1 hour before',
    '2 hours before',
    '1 day before',
    '2 days before',
  ],
  supportStatus: ['open', 'in_progress', 'resolved'],
  timelineStatus: ['Applied', 'Shortlisted', 'Interview', 'Selected', 'Rejected'],
};

const MODEL_INDEXES = {
  users: [
    { keys: { email: 1 }, options: { unique: true } },
  ],
  admin_accounts: [
    { keys: { email: 1 }, options: { unique: true } },
  ],
  user_login_attempts: [
    { keys: { resetAt: 1 } },
  ],
  admin_login_attempts: [
    { keys: { resetAt: 1 } },
  ],
  user_revoked_tokens: [
    { keys: { expiresAt: 1 } },
  ],
  admin_revoked_tokens: [
    { keys: { expiresAt: 1 } },
  ],
  admin_audit_logs: [
    { keys: { createdAt: -1 } },
  ],
  applications: [
    { keys: { userId: 1, appliedDate: -1, createdAt: -1 } },
    { keys: { userId: 1, status: 1 } },
    { keys: { userId: 1, followUpDate: 1 } },
  ],
  interviews: [
    { keys: { userId: 1, scheduledDate: 1, scheduledTime: 1 } },
    { keys: { userId: 1, applicationId: 1 } },
  ],
  resumes: [
    { keys: { userId: 1 } },
    { keys: { userId: 1, createdAt: -1 } },
  ],
  activities: [
    { keys: { userId: 1, createdAt: -1 } },
  ],
  notifications: [
    { keys: { userId: 1, createdAt: -1 } },
    { keys: { userId: 1, read: 1 } },
  ],
  support_requests: [
    { keys: { userId: 1, createdAt: -1 } },
  ],
};

const sourcePath = path.resolve(process.cwd(), 'data', 'placely.db');

let sqlite;
let mongoConnected = false;
let failed = false;
let migrationCommitted = false;
let verificationMode = false;

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function rows(db, table) {
  return db.prepare(`SELECT * FROM "${table}"`).all();
}

function required(value, field, recordId) {
  assert(
    value !== null && value !== undefined,
    `${field} is missing in record ${recordId}`
  );
  return value;
}

function validEnum(value, allowed, field, recordId) {
  assert(
    allowed.includes(value),
    `Invalid ${field} "${value}" in record ${recordId}`
  );
}

function toBoolean(value, field, recordId) {
  assert(
    value === 0 || value === 1,
    `${field} must be 0 or 1 in record ${recordId}; received ${value}`
  );
  return value === 1;
}

function checkUniqueIds(documents, collection) {
  const seen = new Set();

  for (const doc of documents) {
    assert(
      doc._id !== null && doc._id !== undefined,
      `${collection}: document has no _id`
    );

    assert(
      !seen.has(String(doc._id)),
      `${collection}: duplicate _id ${doc._id}`
    );

    seen.add(String(doc._id));
  }
}

function groupBy(items, key) {
  const result = new Map();

  for (const item of items) {
    const value = item[key];

    if (!result.has(value)) {
      result.set(value, []);
    }

    result.get(value).push(item);
  }

  return result;
}

function validateUserReferences(documents, userIds, collection) {
  for (const doc of documents) {
    assert(
      userIds.has(doc.userId),
      `${collection}: user ${doc.userId} does not exist`
    );
  }
}

function buildDocuments(source) {
  const users = source.users;
  const profiles = source.user_profiles;
  const education = source.user_education;
  const groups = source.user_skill_groups;
  const skills = source.user_skills;

  const educationByUser = groupBy(education, 'user_id');
  const groupsByUser = groupBy(groups, 'user_id');
  const skillsByGroup = groupBy(skills, 'group_id');
  const profileByUser = new Map(profiles.map(item => [item.user_id, item]));

  const userDocuments = users.map(user => {
    const id = user.id;
    const profile = profileByUser.get(id);

    required(profile, 'profile', id);

    const userEducation = (educationByUser.get(id) ?? [])
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map(item => ({
        id: item.id,
        degree: item.degree,
        institution: item.institution,
        period: item.period,
        details: item.details,
        createdAt: item.created_at,
        updatedAt: item.updated_at,
      }));

    const userSkillGroups = (groupsByUser.get(id) ?? [])
      .sort((a, b) => a.sort_order - b.sort_order)
      .map(group => ({
        id: group.id,
        category: group.category,
        sortOrder: group.sort_order,
        skills: (skillsByGroup.get(group.id) ?? [])
          .sort((a, b) => a.sort_order - b.sort_order)
          .map(skill => ({
            id: skill.id,
            name: skill.name,
            sortOrder: skill.sort_order,
          })),
        createdAt: group.created_at,
        updatedAt: group.updated_at,
      }));

    return {
      _id: id,
      email: user.email,
      passwordHash: user.password_hash,
      salt: user.salt,
      role: user.role,
      profile: {
        name: profile.name,
        headline: profile.headline,
        location: profile.location,
        inAppReminders: toBoolean(
          profile.in_app_reminders, 'in_app_reminders', id
        ),
        emailAlerts: toBoolean(
          profile.email_alerts, 'email_alerts', id
        ),
        defaultLeadTime: profile.default_lead_time,
        darkMode: toBoolean(profile.dark_mode, 'dark_mode', id),
        updatedAt: profile.updated_at,
      },
      education: userEducation,
      skillGroups: userSkillGroups,
      createdAt: user.created_at,
      updatedAt: user.updated_at,
    };
  });

  const adminAccounts = source.admin_accounts.map(item => ({
    _id: item.id,
    email: item.email,
    passwordHash: item.password_hash,
    salt: item.salt,
    claimedAt: item.claimed_at,
    updatedAt: item.updated_at,
  }));

  const adminConfigs = source.admin_config.map(item => ({
    _id: item.id,
    requireLoginOnLaunch: toBoolean(
      item.require_login_on_launch,
      'require_login_on_launch',
      item.id
    ),
    accountTierOverride: item.account_tier_override,
    systemAnnouncement: item.system_announcement,
    updatedAt: item.updated_at,
  }));

  const adminAuditLogs = source.admin_audit_logs.map(item => ({
    _id: item.id,
    actor: item.actor,
    action: item.action,
    detail: item.detail,
    createdAt: item.created_at,
  }));

  const adminLoginAttempts = source.admin_login_attempts.map(item => ({
    _id: item.client_key,
    failureCount: item.failure_count,
    resetAt: item.reset_at,
  }));

  const adminRevokedTokens = source.admin_revoked_tokens.map(item => ({
    _id: item.jti,
    expiresAt: item.expires_at,
  }));

  const supportRequests = source.support_requests.map(item => {
    validEnum(
      item.status,
      ENUMS.supportStatus,
      'support request status',
      item.id
    );

    return {
      _id: item.id,
      userId: item.user_id,
      email: item.email,
      message: item.message,
      status: item.status,
      createdAt: item.created_at,
      updatedAt: item.updated_at,
    };
  });

  const userLoginAttempts = source.user_login_attempts.map(item => ({
    _id: item.client_key,
    failureCount: item.failure_count,
    resetAt: item.reset_at,
  }));

  const userRevokedTokens = source.user_revoked_tokens.map(item => ({
    _id: item.jti,
    expiresAt: item.expires_at,
  }));

  const notesByApplication = groupBy(
    source.application_notes, 'application_id'
  );
  const timelineByApplication = groupBy(
    source.application_timeline, 'application_id'
  );
  const checklistByApplication = groupBy(
    source.application_checklist, 'application_id'
  );

  const applications = source.applications.map(item => {
    const recruiterValues = [
      item.recruiter_name,
      item.recruiter_role,
      item.recruiter_email,
    ];

    const hasRecruiter = recruiterValues.some(
      value => value !== null && value !== undefined
    );

    validEnum(item.status, ENUMS.application, 'application status', item.id);

    return {
      _id: item.id,
      userId: item.user_id,
      company: item.company,
      role: item.role,
      location: item.location,
      appliedDate: item.applied_date,
      followUpDate: item.follow_up_date,
      status: item.status,
      jobUrl: item.job_url,
      salaryRange: item.salary_range,
      notes: item.notes,
      attachedResumeId: item.attached_resume_id,
      ...(hasRecruiter
        ? {
            recruiter: {
              name: item.recruiter_name,
              role: item.recruiter_role,
              email: item.recruiter_email,
            },
          }
        : {}),
      notesList: (notesByApplication.get(item.id) ?? [])
        .sort((a, b) => a.sort_order - b.sort_order)
        .map(note => ({
          id: note.id,
          text: note.text,
          createdLabel: note.created_label,
          sortOrder: note.sort_order,
          createdAt: note.created_at,
        })),
      timeline: (timelineByApplication.get(item.id) ?? [])
        .sort((a, b) => a.sort_order - b.sort_order)
        .map(entry => {
          validEnum(
            entry.status,
            ENUMS.timelineStatus,
            'timeline status',
            entry.id
          );

          return {
            id: entry.id,
            title: entry.title,
            date: entry.display_date,
            description: entry.description,
            status: entry.status,
            sortOrder: entry.sort_order,
            createdAt: entry.created_at,
          };
        }),
      checklist: (checklistByApplication.get(item.id) ?? [])
        .sort((a, b) => a.sort_order - b.sort_order)
        .map(entry => ({
          id: entry.id,
          text: entry.text,
          completed: toBoolean(
            entry.completed, 'checklist.completed', entry.id
          ),
          sortOrder: entry.sort_order,
          createdAt: entry.created_at,
        })),
      createdAt: item.created_at,
      updatedAt: item.updated_at,
    };
  });

  const interviews = source.interviews.map(item => {
    validEnum(
      item.round_type,
      ENUMS.interviewRound,
      'interview round type',
      item.id
    );
    validEnum(item.format, ENUMS.interviewFormat, 'interview format', item.id);
    validEnum(
      item.action_type,
      ENUMS.interviewAction,
      'interview action type',
      item.id
    );
    validEnum(
      item.reminder_lead_time,
      ENUMS.reminderLeadTime,
      'reminder lead time',
      item.id
    );

    return {
      _id: item.id,
      userId: item.user_id,
      applicationId: item.application_id,
      company: item.company,
      role: item.role,
      locationOrMode: item.location_or_mode,
      roundType: item.round_type,
      format: item.format,
      scheduledDate: item.scheduled_date,
      scheduledTime: item.scheduled_time,
      displayTime: item.display_time,
      countdownLabel: item.countdown_label,
      actionType: item.action_type,
      actionUrl: item.action_url,
      reminderLeadTime: item.reminder_lead_time,
      interviewerInfo: item.interviewer_info,
      prepNotes: item.prep_notes,
      reminderEnabled: toBoolean(
        item.reminder_enabled, 'reminder_enabled', item.id
      ),
      createdAt: item.created_at,
      updatedAt: item.updated_at,
    };
  });

  const resumes = source.resumes.map(item => ({
    _id: item.id,
    userId: item.user_id,
    fileName: item.file_name,
    targetRole: item.target_role,
    fileSizeLabel: item.file_size_label,
    isPrimary: toBoolean(item.is_primary, 'is_primary', item.id),
    dataUrl: item.data_url,
    uploadedAtLabel: item.uploaded_at_label,
    createdAt: item.created_at,
    updatedAt: item.updated_at,
  }));

  const activities = source.activities.map(item => {
    validEnum(item.type, ENUMS.activity, 'activity type', item.id);

    return {
      _id: item.id,
      userId: item.user_id,
      type: item.type,
      prefixText: item.prefix_text,
      highlightText: item.highlight_text,
      suffixText: item.suffix_text,
      timestampLabel: item.timestamp_label,
      createdAt: item.created_at,
    };
  });

  const notifications = source.notifications.map(item => ({
    _id: item.id,
    userId: item.user_id,
    title: item.title,
    detail: item.detail,
    timeLabel: item.time_label,
    read: toBoolean(item.read, 'notification.read', item.id),
    targetTab: item.target_tab,
    targetAppId: item.target_app_id,
    createdAt: item.created_at,
  }));

  return {
    users: userDocuments,
    support_requests: supportRequests,
    user_login_attempts: userLoginAttempts,
    user_revoked_tokens: userRevokedTokens,
    admin_accounts: adminAccounts,
    admin_configs: adminConfigs,
    admin_audit_logs: adminAuditLogs,
    admin_login_attempts: adminLoginAttempts,
    admin_revoked_tokens: adminRevokedTokens,
    applications,
    interviews,
    resumes,
    activities,
    notifications,
  };
}

function assertUniqueField(list, field, collection) {
  const values = list.map(item => item[field]);

  assert(
    values.every(value => typeof value === 'string' && value.trim() !== ''),
    `${collection}.${field} contains a missing or invalid value`
  );

  assert(
    new Set(values).size === values.length,
    `${collection}.${field} contains duplicate values`
  );
}

function validateDocuments(documents) {
  assertUniqueField(documents.users, 'email', 'users');
  assertUniqueField(documents.admin_accounts, 'email', 'admin_accounts');

  for (const [collection, list] of Object.entries(documents)) {
    checkUniqueIds(list, collection);

    assert(
      list.length === EXPECTED_DESTINATION_COUNTS[collection],
      `${collection}: expected ${EXPECTED_DESTINATION_COUNTS[collection]} documents, got ${list.length}`
    );
  }

  const userIds = new Set(documents.users.map(item => item._id));
  const applicationById = new Map(
    documents.applications.map(item => [item._id, item])
  );
  const resumeById = new Map(
    documents.resumes.map(item => [item._id, item])
  );

  for (const collection of [
    'support_requests',
    'applications',
    'interviews',
    'resumes',
    'activities',
    'notifications',
  ]) {
    validateUserReferences(documents[collection], userIds, collection);
  }

  for (const interview of documents.interviews) {
    const application = applicationById.get(interview.applicationId);

    assert(
      application,
      `Interview ${interview._id} references missing application ${interview.applicationId}`
    );

    assert(
      application.userId === interview.userId,
      `Interview ${interview._id} and its application have different owners`
    );
  }

  for (const application of documents.applications) {
    if (application.attachedResumeId !== null) {
      const resume = resumeById.get(application.attachedResumeId);

      assert(
        resume,
        `Application ${application._id} references missing resume ${application.attachedResumeId}`
      );

      assert(
        resume.userId === application.userId,
        `Application ${application._id} references another user's resume`
      );
    }
  }

  for (const notification of documents.notifications) {
    if (notification.targetAppId !== null) {
      const application = applicationById.get(notification.targetAppId);

      assert(
        application,
        `Notification ${notification._id} references missing application ${notification.targetAppId}`
      );

      assert(
        application.userId === notification.userId,
        `Notification ${notification._id} references another user's application`
      );
    }
  }

  const educationIds = new Set();
  const groupIds = new Set();
  const skillIds = new Set();

  for (const user of documents.users) {
    for (const item of user.education) {
      assert(!educationIds.has(item.id), `Duplicate education ID ${item.id}`);
      educationIds.add(item.id);
    }

    for (const group of user.skillGroups) {
      assert(!groupIds.has(group.id), `Duplicate skill group ID ${group.id}`);
      groupIds.add(group.id);

      for (const skill of group.skills) {
        assert(!skillIds.has(skill.id), `Duplicate skill ID ${skill.id}`);
        skillIds.add(skill.id);
      }
    }
  }

  assert(
    educationIds.size === EXPECTED_SOURCE_COUNTS.user_education,
    'Embedded education count does not match SQLite'
  );

  assert(
    groupIds.size === EXPECTED_SOURCE_COUNTS.user_skill_groups,
    'Embedded skill group count does not match SQLite'
  );

  assert(
    skillIds.size === EXPECTED_SOURCE_COUNTS.user_skills,
    'Embedded skill count does not match SQLite'
  );

  const embeddedNotes = documents.applications.reduce(
    (total, item) => total + item.notesList.length, 0
  );
  const embeddedTimeline = documents.applications.reduce(
    (total, item) => total + item.timeline.length, 0
  );
  const embeddedChecklist = documents.applications.reduce(
    (total, item) => total + item.checklist.length, 0
  );

  assert(
    embeddedNotes === EXPECTED_SOURCE_COUNTS.application_notes,
    'Embedded application notes count does not match SQLite'
  );
  assert(
    embeddedTimeline === EXPECTED_SOURCE_COUNTS.application_timeline,
    'Embedded application timeline count does not match SQLite'
  );
  assert(
    embeddedChecklist === EXPECTED_SOURCE_COUNTS.application_checklist,
    'Embedded application checklist count does not match SQLite'
  );
}

function normalizeForComparison(value) {
  if (value instanceof Date) {
    return value.toISOString();
  }

  if (Array.isArray(value)) {
    return value.map(normalizeForComparison);
  }

  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value)
        .filter(key => key !== '__v')
        .sort()
        .map(key => [key, normalizeForComparison(value[key])])
    );
  }

  return value;
}

async function verifyMigratedDocuments(db, expectedDocuments) {
  console.log('\n========== DATA VERIFICATION ==========\n');

  const actualCollections = await db.listCollections().toArray();

  const actualCollectionNames = new Set(
    actualCollections.map(item => item.name)
  );

  const expectedCollectionNames = Object.keys(expectedDocuments);

  assert(
    actualCollectionNames.size === expectedCollectionNames.length,
    `Expected ${expectedCollectionNames.length} collections, found ${actualCollectionNames.size}`
  );

  for (const collection of expectedCollectionNames) {
    assert(
      actualCollectionNames.has(collection),
      `Missing MongoDB collection: ${collection}`
    );

    const actualDocuments = await db.collection(collection)
      .find({})
      .toArray();

    const expected = expectedDocuments[collection];

    assert(
      actualDocuments.length === expected.length,
      `${collection}: expected ${expected.length} documents, found ${actualDocuments.length}`
    );

    const expectedById = new Map(
      expected.map(item => [String(item._id), item])
    );

    const actualById = new Map(
      actualDocuments.map(item => [String(item._id), item])
    );

    for (const [id, expectedDocument] of expectedById) {
      const actualDocument = actualById.get(id);

      assert(
        actualDocument,
        `${collection}: missing document ID ${id}`
      );

      const expectedJson = JSON.stringify(
        normalizeForComparison(expectedDocument)
      );

      const actualJson = JSON.stringify(
        normalizeForComparison(actualDocument)
      );

      assert(
        actualJson === expectedJson,
        `${collection}: data mismatch in document ID ${id}`
      );
    }

    console.log(
      `[PASS] ${collection}: ${actualDocuments.length} documents fully matched`
    );
  }

  console.log('\n[PASS] All MongoDB documents match SQLite mapping');
}

async function migrateDocuments(db, documents) {
  const session = await mongoose.startSession();

  try {
    session.startTransaction({
      readConcern: { level: 'snapshot' },
      writeConcern: { w: 'majority' },
      readPreference: 'primary',
    });

    console.log('\nStarting MongoDB migration transaction...\n');

    for (const [collection, list] of Object.entries(documents)) {
      if (list.length === 0) {
        console.log(`[SKIP] ${collection}: no documents`);
        continue;
      }

      await db.collection(collection).insertMany(list, {
        session,
        ordered: true,
      });

      console.log(`[INSERTED] ${collection}: ${list.length}`);
    }

    console.log('\nVerifying imported MongoDB documents...\n');

    for (const [collection, expectedDocuments] of Object.entries(documents)) {
      if (expectedDocuments.length === 0) {
        continue;
      }

      const mongoCollection = db.collection(collection);

      const actualCount = await mongoCollection.countDocuments(
        {},
        { session }
      );

      assert(
        actualCount === expectedDocuments.length,
        `${collection}: expected ${expectedDocuments.length} documents, found ${actualCount}`
      );

      const actualDocuments = await mongoCollection.find(
        {},
        {
          projection: { _id: 1 },
          session,
        }
      ).toArray();

      const expectedIds = new Set(
        expectedDocuments.map(item => JSON.stringify(item._id))
      );

      const actualIds = new Set(
        actualDocuments.map(item => JSON.stringify(item._id))
      );

      assert(
        actualIds.size === expectedIds.size,
        `${collection}: duplicate or unexpected document IDs detected`
      );

      for (const id of expectedIds) {
        assert(
          actualIds.has(id),
          `${collection}: imported document ID ${id} is missing`
        );
      }

      console.log(
        `[VERIFIED] ${collection}: ${actualCount} documents and all IDs`
      );
    }

    await session.commitTransaction();

    migrationCommitted = true;

    console.log('\n[PASS] MongoDB transaction committed successfully');
  } catch (error) {
    if (session.inTransaction()) {
      await session.abortTransaction();
      console.error('\n[ROLLBACK] MongoDB transaction aborted');
    }

    throw error;
  } finally {
    await session.endSession();
  }
}

async function createModelIndexes(db) {
  console.log('\nCreating model indexes...\n');

  for (const [collection, indexes] of Object.entries(MODEL_INDEXES)) {
    const mongoCollection = db.collection(collection);

    for (const index of indexes) {
      const name = await mongoCollection.createIndex(
        index.keys,
        index.options ?? {}
      );

      console.log(`[INDEXED] ${collection}: ${name}`);
    }
  }

  console.log('\n[PASS] All model indexes created');
}

async function main() {
  const args = process.argv.slice(2);

  assert(
    args.every(arg =>
      ['--dry-run', '--apply', '--verify'].includes(arg)
    ),
    'Invalid argument. Use --dry-run, --apply or --verify.'
  );

  assert(
    args.length <= 1,
    'Use only one mode: --dry-run, --apply or --verify.'
  );

  const applyMode = args.includes('--apply');
  const verifyMode = args.includes('--verify');

  verificationMode = verifyMode;

  const mode = applyMode
    ? 'APPLY'
    : verifyMode
      ? 'VERIFY'
      : 'READ ONLY';

  console.log(
    applyMode
      ? '\n========== PLACELY MIGRATION APPLY ==========\n'
      : verifyMode
        ? '\n========== PLACELY MIGRATION VERIFY ==========\n'
        : '\n========== PLACELY MIGRATION DRY RUN ==========\n'
  );

  console.log('Mode:', mode);
  console.log('SQLite:', sourcePath);

  sqlite = new DatabaseSync(sourcePath, { readOnly: true });

  const integrity = sqlite.prepare('PRAGMA integrity_check').all();

  assert(
    integrity.length === 1 && integrity[0].integrity_check === 'ok',
    'SQLite integrity check failed'
  );

  console.log('[PASS] SQLite integrity');

  const foreignKeyErrors = sqlite.prepare('PRAGMA foreign_key_check').all();

  assert(
    foreignKeyErrors.length === 0,
    `SQLite has ${foreignKeyErrors.length} foreign-key violations`
  );

  console.log('[PASS] SQLite foreign keys');

  const actualTables = new Set(
    sqlite.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'"
    ).all().map(item => item.name)
  );

  for (const table of Object.keys(EXPECTED_SOURCE_COUNTS)) {
    assert(actualTables.has(table), `Missing SQLite table: ${table}`);
  }

  console.log('[PASS] All 21 source tables exist');

  const source = {};
  let totalSourceRows = 0;

  console.log('\nSQLite source counts:\n');

  for (const [table, expected] of Object.entries(EXPECTED_SOURCE_COUNTS)) {
    const data = rows(sqlite, table);

    source[table] = data;
    totalSourceRows += data.length;

    assert(
      data.length === expected,
      `${table}: expected ${expected} rows, found ${data.length}`
    );

    console.log(`[PASS] ${table.padEnd(26)} ${data.length}`);
  }

  assert(
    totalSourceRows === 107,
    `Expected 107 source rows, got ${totalSourceRows}`
  );

  console.log('\n[PASS] Total SQLite rows:', totalSourceRows);

  const uri = process.env.MONGODB_URI;

  assert(uri, 'MONGODB_URI is missing from backend .env');

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });

  mongoConnected = true;

  const db = mongoose.connection.db;

  assert(db, 'MongoDB database handle is unavailable');

  assert(
    mongoose.connection.name === 'placely',
    `Expected MongoDB database placely, connected to ${mongoose.connection.name}`
  );

  console.log('\n[PASS] MongoDB connected to placely');

  if (!verifyMode) {
    const existingCollections = await db.listCollections().toArray();

    assert(
      existingCollections.length === 0,
      `MongoDB destination is not empty. Found ${existingCollections.length} collections. No changes made.`
    );

    console.log('[PASS] MongoDB destination has zero collections');
  } else {
    console.log(
      '[PASS] Verification mode: existing MongoDB data will be read only'
    );
  }

  const documents = buildDocuments(source);

  validateDocuments(documents);

  console.log('\nMongoDB document mapping:\n');

  let totalDestinationDocuments = 0;

  for (const [collection, expected] of Object.entries(EXPECTED_DESTINATION_COUNTS)) {
    const actual = documents[collection].length;

    totalDestinationDocuments += actual;

    console.log(`[PASS] ${collection.padEnd(26)} ${actual}`);
  }

  assert(
    totalDestinationDocuments === 42,
    `Expected 42 destination documents, got ${totalDestinationDocuments}`
  );

  console.log('\nEmbedded records:');
  console.log('  User education: 2');
  console.log('  User skill groups: 3');
  console.log('  User skills: 11');
  console.log('  Application notes: 8');
  console.log('  Application timeline entries: 26');
  console.log('  Application checklist items: 13');

  if (verifyMode) {
    await verifyMigratedDocuments(db, documents);

    console.log('\n==============================================');
    console.log('DATA VERIFICATION COMPLETED SUCCESSFULLY');
    console.log('Source rows checked:', totalSourceRows);
    console.log('MongoDB documents compared:', totalDestinationDocuments);
    console.log('SQLite writes performed: 0');
    console.log('MongoDB writes performed: 0');
    console.log('==============================================\n');
  } else if (applyMode) {
    console.log('\n==============================================');
    console.log('PRE-IMPORT VALIDATION PASSED');
    console.log('Source rows validated:', totalSourceRows);
    console.log('Destination documents prepared:', totalDestinationDocuments);
    console.log('==============================================\n');

    await migrateDocuments(db, documents);
    await createModelIndexes(db);

    console.log('\n==============================================');
    console.log('MIGRATION COMPLETED SUCCESSFULLY');
    console.log('Source rows validated:', totalSourceRows);
    console.log('Destination documents imported:', totalDestinationDocuments);
    console.log('SQLite writes performed: 0');
    console.log('==============================================\n');
  } else {
    console.log('\n==============================================');
    console.log('DRY RUN PASSED');
    console.log('Source rows validated:', totalSourceRows);
    console.log('Destination documents prepared:', totalDestinationDocuments);
    console.log('MongoDB writes performed: 0');
    console.log('SQLite writes performed: 0');
    console.log('==============================================\n');
  }
}

try {
  await main();
} catch (error) {
  failed = true;

  console.error('\nMIGRATION FAILED');
  console.error(error instanceof Error ? error.message : error);

  if (verificationMode) {
    console.error(
      'Verification stopped. No database writes were performed.'
    );
  } else if (migrationCommitted) {
    console.error(
      'MongoDB data was already committed. Index creation may be incomplete. Do not rerun --apply.'
    );
  } else {
    console.error(
      'MongoDB transaction was not confirmed as committed. SQLite was opened read-only.'
    );
  }
} finally {
  if (sqlite) {
    sqlite.close();
  }

  if (mongoConnected) {
    await mongoose.disconnect();
  }
}

if (failed) {
  process.exitCode = 1;
}
