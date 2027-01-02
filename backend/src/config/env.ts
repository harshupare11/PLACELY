import crypto from 'node:crypto';
import path from 'node:path';
import dotenv from 'dotenv';
import { ConfigurationError } from '../common/errors.js';

export type NodeEnv = 'development' | 'test' | 'production';
export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'silent';

export interface AdminRuntimeConfig {
  passcode: string;
  sessionSecret: string;
  sessionTtlMs: number;
  maxLoginAttempts: number;
  lockWindowMs: number;
}

export interface AiRuntimeConfig {
  apiKey: string;
  model: string;
}


export interface UserRuntimeConfig {
  sessionSecret: string;
  sessionTtlMs: number;
  maxLoginAttempts: number;
  lockWindowMs: number;
}

export interface AppConfig {
  nodeEnv: NodeEnv;
  isProduction: boolean;
  isTest: boolean;
  host: string;
  port: number;
  apiPrefix: string;
  logLevel: LogLevel;
  databasePath: string;
  corsOrigins: string[];
  shutdownTimeoutMs: number;
  admin: AdminRuntimeConfig;
  user: UserRuntimeConfig;
  ai: AiRuntimeConfig;
  mongodbUri: string;
}


const VALID_NODE_ENVS: ReadonlySet<NodeEnv> = new Set(['development', 'test', 'production']);
const VALID_LOG_LEVELS: ReadonlySet<LogLevel> = new Set([
  'debug',
  'info',
  'warn',
  'error',
  'silent',
]);

function parsePositiveInt(rawValue: string | undefined, fallback: number, fieldName: string): number {
  if (rawValue === undefined || rawValue.trim() === '') {
    return fallback;
  }
  const trimmed = rawValue.trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new ConfigurationError(`Invalid ${fieldName}: expected positive integer, received "${rawValue}"`);
  }
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new ConfigurationError(`Invalid ${fieldName}: must be greater than 0`);
  }
  return parsed;
}

function parsePort(rawValue: string | undefined, fallback: number): number {
  if (rawValue === undefined || rawValue.trim() === '') {
    return fallback;
  }
  const trimmed = rawValue.trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new ConfigurationError(`Invalid PORT: expected integer between 1 and 65535, received "${rawValue}"`);
  }
  const port = Number.parseInt(trimmed, 10);
  if (port < 1 || port > 65535) {
    throw new ConfigurationError(`Invalid PORT: must be between 1 and 65535, received ${port}`);
  }
  return port;
}

function normalizeApiPrefix(rawValue: string | undefined): string {
  const value = (rawValue ?? '/api/v1').trim();
  if (!value.startsWith('/')) {
    throw new ConfigurationError(`Invalid API_PREFIX: must start with "/", received "${value}"`);
  }
  if (value.length > 1 && value.endsWith('/')) {
    return value.slice(0, -1);
  }
  return value;
}

function resolveDatabasePath(rawValue: string | undefined, baseDir: string): string {
  const value = (rawValue ?? './data/placely.db').trim();
  if (!value) {
    throw new ConfigurationError('Invalid DATABASE_PATH: value cannot be empty');
  }
  if (value === ':memory:') {
    return value;
  }
  return path.isAbsolute(value) ? value : path.resolve(baseDir, value);
}

function parseCorsOrigins(rawValue: string | undefined): string[] {
  const value = (rawValue ?? 'http://localhost:3000').trim();
  if (!value) {
    return [];
  }
  return value
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter((origin) => origin.length > 0);
}

/**
 * Loads .env (outside test runs when requested) and validates foundation runtime settings.
 */
export function loadConfig(
  envSource: Record<string, string | undefined> = process.env,
  options: { loadDotEnv?: boolean; baseDir?: string } = {}
): AppConfig {
  const baseDir = options.baseDir ?? process.cwd();
  const shouldLoadDotEnv = options.loadDotEnv ?? envSource === process.env;

  if (shouldLoadDotEnv && envSource.NODE_ENV !== 'test') {
    dotenv.config({ path: path.resolve(baseDir, '.env'), quiet: true });
  }

  const errors: string[] = [];

  const rawEnv = (envSource.NODE_ENV ?? 'development').trim();
  if (!VALID_NODE_ENVS.has(rawEnv as NodeEnv)) {
    errors.push(`NODE_ENV must be one of development, test, production (received "${rawEnv}")`);
  }
  const nodeEnv = (VALID_NODE_ENVS.has(rawEnv as NodeEnv) ? rawEnv : 'development') as NodeEnv;

  const rawLogLevel = (envSource.LOG_LEVEL ?? (nodeEnv === 'test' ? 'silent' : 'info')).trim();
  if (!VALID_LOG_LEVELS.has(rawLogLevel as LogLevel)) {
    errors.push(
      `LOG_LEVEL must be one of debug, info, warn, error, silent (received "${rawLogLevel}")`
    );
  }
  const logLevel = (VALID_LOG_LEVELS.has(rawLogLevel as LogLevel) ? rawLogLevel : 'info') as LogLevel;

  const host = (envSource.HOST ?? '0.0.0.0').trim();
  if (!host) {
    errors.push('HOST cannot be empty');
  }

  let port = 4000;
  try {
    port = parsePort(envSource.PORT, 4000);
  } catch (err) {
    errors.push(err instanceof Error ? err.message : 'Invalid PORT');
  }

  let apiPrefix = '/api/v1';
  try {
    apiPrefix = normalizeApiPrefix(envSource.API_PREFIX);
  } catch (err) {
    errors.push(err instanceof Error ? err.message : 'Invalid API_PREFIX');
  }

  let databasePath = path.resolve(baseDir, './data/placely.db');
  try {
    databasePath = resolveDatabasePath(envSource.DATABASE_PATH, baseDir);
  } catch (err) {
    errors.push(err instanceof Error ? err.message : 'Invalid DATABASE_PATH');
  }

  let shutdownTimeoutMs = 10000;
  try {
    shutdownTimeoutMs = parsePositiveInt(envSource.SHUTDOWN_TIMEOUT_MS, 10000, 'SHUTDOWN_TIMEOUT_MS');
  } catch (err) {
    errors.push(err instanceof Error ? err.message : 'Invalid SHUTDOWN_TIMEOUT_MS');
  }

  const adminPasscode = (envSource.ADMIN_PASSCODE ?? '').trim();

  const rawSessionSecret = envSource.ADMIN_SESSION_SECRET?.trim();
  if (rawSessionSecret !== undefined && rawSessionSecret.length > 0 && rawSessionSecret.length < 16) {
    errors.push('Invalid ADMIN_SESSION_SECRET: must be at least 16 characters when set');
  }
  const adminSessionSecret =
    rawSessionSecret && rawSessionSecret.length >= 16
      ? rawSessionSecret
      : crypto.randomBytes(32).toString('hex');

  let adminSessionTtlMs = 8 * 60 * 60 * 1000;
  try {
    adminSessionTtlMs = parsePositiveInt(
      envSource.ADMIN_SESSION_TTL_MS,
      8 * 60 * 60 * 1000,
      'ADMIN_SESSION_TTL_MS'
    );
  } catch (err) {
    errors.push(err instanceof Error ? err.message : 'Invalid ADMIN_SESSION_TTL_MS');
  }

  let adminMaxLoginAttempts = 10;
  try {
    adminMaxLoginAttempts = parsePositiveInt(
      envSource.ADMIN_MAX_LOGIN_ATTEMPTS,
      10,
      'ADMIN_MAX_LOGIN_ATTEMPTS'
    );
  } catch (err) {
    errors.push(err instanceof Error ? err.message : 'Invalid ADMIN_MAX_LOGIN_ATTEMPTS');
  }

  let adminLockWindowMs = 15 * 60 * 1000;
  try {
    adminLockWindowMs = parsePositiveInt(
      envSource.ADMIN_LOCK_WINDOW_MS,
      15 * 60 * 1000,
      'ADMIN_LOCK_WINDOW_MS'
    );
  } catch (err) {
    errors.push(err instanceof Error ? err.message : 'Invalid ADMIN_LOCK_WINDOW_MS');
  }

  const rawUserSessionSecret = envSource.USER_SESSION_SECRET?.trim();
  if (
    rawUserSessionSecret !== undefined &&
    rawUserSessionSecret.length > 0 &&
    rawUserSessionSecret.length < 16
  ) {
    errors.push('Invalid USER_SESSION_SECRET: must be at least 16 characters when set');
  }
  const userSessionSecret =
    rawUserSessionSecret && rawUserSessionSecret.length >= 16
      ? rawUserSessionSecret
      : crypto.randomBytes(32).toString('hex');

  let userSessionTtlMs = 24 * 60 * 60 * 1000;
  try {
    userSessionTtlMs = parsePositiveInt(
      envSource.USER_SESSION_TTL_MS,
      24 * 60 * 60 * 1000,
      'USER_SESSION_TTL_MS'
    );
  } catch (err) {
    errors.push(err instanceof Error ? err.message : 'Invalid USER_SESSION_TTL_MS');
  }

  const mongodbUri = (envSource.MONGODB_URI ?? '').trim();
  if (
    mongodbUri.length > 0 &&
    !mongodbUri.startsWith('mongodb://') &&
    !mongodbUri.startsWith('mongodb+srv://')
  ) {
    errors.push(
      'Invalid MONGODB_URI: must start with "mongodb://" or "mongodb+srv://"'
    );
  }
  const rawGeminiApiKey = (envSource.GEMINI_API_KEY ?? '').trim();
  const geminiModel = (envSource.GEMINI_MODEL ?? 'gemini-2.5-flash').trim() || 'gemini-2.5-flash';

  if (errors.length > 0) {
    throw new ConfigurationError(`Invalid backend configuration:\n- ${errors.join('\n- ')}`, errors);
  }


  return {
    nodeEnv,
    isProduction: nodeEnv === 'production',
    isTest: nodeEnv === 'test',
    host,
    port,
    apiPrefix,
    logLevel,
    databasePath,
    mongodbUri,
    corsOrigins: parseCorsOrigins(envSource.CORS_ORIGIN),
    shutdownTimeoutMs,
    admin: {
      passcode: adminPasscode,
      sessionSecret: adminSessionSecret,
      sessionTtlMs: adminSessionTtlMs,
      maxLoginAttempts: adminMaxLoginAttempts,
      lockWindowMs: adminLockWindowMs,
    },
    user: {
      sessionSecret: userSessionSecret,
      sessionTtlMs: userSessionTtlMs,
      maxLoginAttempts: adminMaxLoginAttempts,
      lockWindowMs: adminLockWindowMs,
    },
    ai: {
      apiKey: rawGeminiApiKey,
      model: geminiModel,
    },
  };
}
