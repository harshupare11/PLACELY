import { BadRequestError } from '../../common/errors.js';
import type {
  ChangeAdminPasswordInput,
  LoginAdminInput,
  SetupAdminInput,
  UpdateAdminConfigInput,
} from './admin.types.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;
const MAX_TIER_LENGTH = 40;
const MAX_ANNOUNCEMENT_LENGTH = 240;

function ensureObjectBody(body: unknown): Record<string, unknown> {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new BadRequestError('Request body must be a JSON object.');
  }
  return body as Record<string, unknown>;
}

export function normalizeAndValidateEmail(rawEmail: unknown): string {
  if (typeof rawEmail !== 'string') {
    throw new BadRequestError('Please provide a valid admin email address.');
  }
  const trimmed = rawEmail.trim().toLowerCase();
  if (trimmed.length < 3 || trimmed.length > 120 || !EMAIL_REGEX.test(trimmed)) {
    throw new BadRequestError('Please provide a valid admin email address.');
  }
  return trimmed;
}

export function validateSetupInput(body: unknown): SetupAdminInput {
  const obj = ensureObjectBody(body);
  const email = normalizeAndValidateEmail(obj.email);
  const password = obj.password;

  if (
    typeof password !== 'string' ||
    password.length < MIN_PASSWORD_LENGTH ||
    password.length > MAX_PASSWORD_LENGTH
  ) {
    throw new BadRequestError(
      `Password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.`
    );
  }

  return { email, password };
}

export function validateLoginInput(body: unknown): LoginAdminInput {
  const obj = ensureObjectBody(body);
  const email = normalizeAndValidateEmail(obj.email);
  const password = obj.password;

  if (typeof password !== 'string' || password.length === 0 || password.length > MAX_PASSWORD_LENGTH) {
    throw new BadRequestError('Password is required.');
  }

  return { email, password };
}

export function validateUpdateConfigInput(body: unknown): UpdateAdminConfigInput {
  const obj = ensureObjectBody(body);
  const result: UpdateAdminConfigInput = {};

  if (obj.requireLoginOnLaunch !== undefined) {
    if (typeof obj.requireLoginOnLaunch !== 'boolean') {
      throw new BadRequestError('requireLoginOnLaunch must be a boolean.');
    }
    result.requireLoginOnLaunch = obj.requireLoginOnLaunch;
  }

  if (obj.accountTierOverride !== undefined) {
    if (typeof obj.accountTierOverride !== 'string') {
      throw new BadRequestError('accountTierOverride must be a string.');
    }
    const trimmed = obj.accountTierOverride.trim();
    if (trimmed.length === 0 || trimmed.length > MAX_TIER_LENGTH) {
      throw new BadRequestError(
        `accountTierOverride must be between 1 and ${MAX_TIER_LENGTH} characters.`
      );
    }
    result.accountTierOverride = trimmed;
  }

  if (obj.systemAnnouncement !== undefined) {
    if (typeof obj.systemAnnouncement !== 'string') {
      throw new BadRequestError('systemAnnouncement must be a string.');
    }
    result.systemAnnouncement = obj.systemAnnouncement.trim().slice(0, MAX_ANNOUNCEMENT_LENGTH);
  }

  if (
    result.requireLoginOnLaunch === undefined &&
    result.accountTierOverride === undefined &&
    result.systemAnnouncement === undefined
  ) {
    throw new BadRequestError('Provide at least one valid configuration field to update.');
  }

  return result;
}

export function validateChangePasswordInput(body: unknown): ChangeAdminPasswordInput {
  const obj = ensureObjectBody(body);
  const { currentPassword, newPassword } = obj;

  if (
    typeof currentPassword !== 'string' ||
    currentPassword.length === 0 ||
    currentPassword.length > MAX_PASSWORD_LENGTH
  ) {
    throw new BadRequestError('Current password is required.');
  }

  if (
    typeof newPassword !== 'string' ||
    newPassword.length < MIN_PASSWORD_LENGTH ||
    newPassword.length > MAX_PASSWORD_LENGTH
  ) {
    throw new BadRequestError(
      `New password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.`
    );
  }

  if (currentPassword === newPassword) {
    throw new BadRequestError('New password must be different from your current password.');
  }

  return { currentPassword, newPassword };
}

export function parseAuditLogLimit(rawLimit: unknown, fallback = 50): number {
  if (rawLimit === undefined || rawLimit === '') {
    return fallback;
  }
  if (typeof rawLimit !== 'string' || !/^\d+$/.test(rawLimit.trim())) {
    throw new BadRequestError('limit query parameter must be an integer between 1 and 100.');
  }
  const parsed = Number.parseInt(rawLimit.trim(), 10);
  if (parsed < 1 || parsed > 100) {
    throw new BadRequestError('limit query parameter must be between 1 and 100.');
  }
  return parsed;
}
