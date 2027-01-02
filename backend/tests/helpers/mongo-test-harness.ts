import assert from 'node:assert/strict';
import fs from 'node:fs';
import type http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { createApp } from '../../src/app.js';
import { ApplicationsMongoRepository } from '../../src/modules/applications/applications.mongodb.repository.js';
import { InterviewsMongoRepository } from '../../src/modules/interviews/interviews.mongodb.repository.js';
import { ResumesMongoRepository } from '../../src/modules/resumes/resumes.mongodb.repository.js';
import { FeedMongoRepository } from '../../src/modules/feed/feed.mongodb.repository.js';
import { createLogger } from '../../src/common/logger.js';
import { loadConfig } from '../../src/config/env.js';
import {
  createMongoDatabaseClient,
  type MongoDatabaseClient,
} from '../../src/database/mongodb.js';

const SAFE_TEST_DATABASE = 'placely_test';

async function seedMongoTestWorkspace(options: { launchGate: boolean }): Promise<void> {
  assertSafeConnectedDatabase();

  const db = mongoose.connection.db;
  assert.ok(db, 'MongoDB test database handle unavailable');

  const now = new Date().toISOString();

  await db.collection('users').insertOne({
    _id: 1,
    email: 'alex.m@example.com',
    passwordHash: null,
    salt: null,
    role: 'user',
    profile: {
      name: 'Alex Morgan',
      headline: 'Senior Frontend & Product Engineer',
      location: 'San Francisco, CA',
      inAppReminders: true,
      emailAlerts: true,
      defaultLeadTime: '24 hours before interview',
      darkMode: false,
      updatedAt: now,
    },
    education: [
      {
        id: 'edu-1',
        degree: 'B.S. in Computer Science',
        institution: 'Stanford University',
        period: '2018 - 2022',
        details: 'GPA: 3.84 / 4.0',
        createdAt: '2026-12-01T10:00:00.000Z',
        updatedAt: '2026-12-01T10:00:00.000Z',
      },
      {
        id: 'edu-2',
        degree: 'Full-Stack Web Development Bootcamp',
        institution: 'App Academy',
        period: '2022',
        details: 'Immersive 1000-hour software engineering program.',
        createdAt: '2026-12-01T09:00:00.000Z',
        updatedAt: '2026-12-01T09:00:00.000Z',
      },
    ],
    skillGroups: [
      {
        id: 'sg-1',
        category: 'Frontend Engineering',
        sortOrder: 0,
        createdAt: now,
        updatedAt: now,
        skills: ['React / Next.js', 'TypeScript', 'Tailwind CSS', 'HTML5 / CSS3']
          .map((name, index) => ({ id: index + 1, name, sortOrder: index })),
      },
      {
        id: 'sg-2',
        category: 'Backend & Cloud',
        sortOrder: 1,
        createdAt: now,
        updatedAt: now,
        skills: ['Node.js', 'Python / FastAPI', 'PostgreSQL', 'AWS Lambda']
          .map((name, index) => ({ id: index + 1, name, sortOrder: index })),
      },
      {
        id: 'sg-3',
        category: 'Tools & Methodologies',
        sortOrder: 2,
        createdAt: now,
        updatedAt: now,
        skills: ['Git / GitHub Actions', 'Docker', 'Agile / Scrum']
          .map((name, index) => ({ id: index + 1, name, sortOrder: index })),
      },
    ],
    createdAt: now,
    updatedAt: now,
  } as never);

  await db
    .collection<{ _id: string; seq: number }>('sequence_counters')
    .updateOne(
      { _id: 'users' },
      { $set: { seq: 1 } },
      { upsert: true }
    );

  // Deterministic Module 1 governance state. Anonymous workspace-mode suites
  // seed the gate off explicitly; admin suites leave it on to verify the
  // login-first default without relying on leftovers from prior test files.
  await db
    .collection<{
      _id: number;
      requireLoginOnLaunch: boolean;
      accountTierOverride: string;
      systemAnnouncement: string;
      updatedAt: string;
    }>('admin_configs')
    .updateOne(
    { _id: 1 },
    {
      $set: {
        requireLoginOnLaunch: options.launchGate,
        accountTierOverride: 'Pro Account',
        systemAnnouncement: '',
        updatedAt: now,
      },
    },
    { upsert: true }
  );

  // Seed module fixtures only in the verified placely_test database.
  await new ApplicationsMongoRepository().resetApplications(1);
  await new InterviewsMongoRepository().resetInterviews(1);
  await new ResumesMongoRepository().resetResumes(1);
  await new FeedMongoRepository().resetWorkspaceFeed(1);
}

export interface MongoTestServer {
  baseUrl: string;
  apiUrl: string;
  mongoClient: MongoDatabaseClient;
  close: () => Promise<void>;
}

let cachedProbe: { uri: string; ready: boolean; skipReason?: string } | null = null;

function resolveMongoTestUri(): string {
  const fromProcess = (process.env.MONGODB_TEST_URI ?? '').trim();
  if (fromProcess) return fromProcess;

  const envPath = path.resolve(process.cwd(), '.env');
  if (fs.existsSync(envPath)) {
    const parsed = dotenv.parse(fs.readFileSync(envPath, 'utf8'));
    if (parsed.MONGODB_TEST_URI?.trim()) {
      return parsed.MONGODB_TEST_URI.trim();
    }
  }

  return '';
}

function assertSafeTestDatabaseUri(uri: string): void {
  let databaseName: string;

  try {
    const parsed = new URL(uri);
    databaseName = decodeURIComponent(parsed.pathname.replace(/^\/+/, ''));
  } catch {
    throw new Error('Invalid MONGODB_TEST_URI. Expected a valid MongoDB connection URI.');
  }

  if (databaseName !== SAFE_TEST_DATABASE) {
    throw new Error(
      `Unsafe MongoDB test URI: database must be exactly "${SAFE_TEST_DATABASE}". ` +
      'Production and other databases are not allowed.'
    );
  }
}

function assertSafeConnectedDatabase(): void {
  if (mongoose.connection.name !== SAFE_TEST_DATABASE) {
    throw new Error(
      `Refusing test operation: connected database is "${mongoose.connection.name}", ` +
      `expected "${SAFE_TEST_DATABASE}".`
    );
  }
}

export async function ensureMongoTestConnection(): Promise<{
  ready: boolean;
  uri: string;
  skipReason?: string;
}> {
  const uri = resolveMongoTestUri();

  if (!uri) {
    return {
      ready: false,
      uri: '',
      skipReason: 'MONGODB_TEST_URI is not set; skipping live MongoDB API integration test.',
    };
  }

  // Validate before opening any database connection.
  assertSafeTestDatabaseUri(uri);

  if (cachedProbe && cachedProbe.uri === uri) return cachedProbe;

  try {
    if (mongoose.connection.readyState === 1) {
      assertSafeConnectedDatabase();
    } else {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
    }

    assertSafeConnectedDatabase();
    await mongoose.connection.db?.admin().ping();

    cachedProbe = { uri, ready: true };
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Unsafe')) {
      throw err;
    }

    const message = err instanceof Error ? err.message : String(err);
    cachedProbe = {
      uri,
      ready: false,
      skipReason: `MONGODB_TEST_URI unreachable (${message}); skipping live MongoDB API integration test.`,
    };
  }

  return cachedProbe;
}

export async function clearMongoTestCollections(): Promise<void> {
  if (mongoose.connection.readyState !== 1) return;

  // Never delete anything unless the active connection is the dedicated test DB.
  assertSafeConnectedDatabase();

  // Enumerate collections from the native database handle, not from Mongoose's
  // lazily-populated connection registry. Registry-based enumeration missed
  // collections created by earlier test-file processes and leaked state between
  // suites (duplicate-key reseeding, stale admin gate config).
  const db = mongoose.connection.db;
  assert.ok(db, 'MongoDB test database handle unavailable');

  const collections = await db.collections();
  await Promise.all(collections.map((collection) => collection.deleteMany({})));
}

export async function disconnectMongoTestConnection(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  cachedProbe = null;
}

export async function startMongoTestApp(
  overrides: Record<string, string> = {},
  options: { resetCollections?: boolean; launchGate?: boolean } = {}
): Promise<MongoTestServer> {
  const probe = await ensureMongoTestConnection();
  assert.ok(probe.ready, probe.skipReason ?? 'MongoDB test connection unavailable');

  assertSafeConnectedDatabase();

  if (options.resetCollections !== false) {
    await clearMongoTestCollections();
    await seedMongoTestWorkspace({
      launchGate: options.launchGate ?? false,
    });
  }

  const config = loadConfig(
    {
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      MONGODB_URI: probe.uri,
      API_PREFIX: '/api/v1',
      ADMIN_SESSION_SECRET: 'admin-test-secret-0123456789abcdef',
      USER_SESSION_SECRET: 'user-test-secret-fedcba9876543210',
      ...overrides,
    },
    { loadDotEnv: false }
  );

  // Prevent an override from redirecting the application to production.
  assertSafeTestDatabaseUri(config.mongodbUri);

  const logger = createLogger({ level: config.logLevel });
  const mongoClient = createMongoDatabaseClient();
  await mongoClient.connect(config.mongodbUri);

  assertSafeConnectedDatabase();

  const app = createApp({ config, logger, mongoClient });
  const server = await new Promise<http.Server>((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });

  const address = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  return {
    baseUrl,
    apiUrl: `${baseUrl}${config.apiPrefix}`,
    mongoClient,
    close: async () => {
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    },
  };
}
