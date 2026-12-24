import { BadRequestError } from '../../common/errors.js';
import { normalizeAndValidateEmail } from '../admin/admin.validation.js';
import type {
  ChangeUserPasswordInput,
  CreateEducationInput,
  CreateSupportRequestInput,
  LoginUserInput,
  RegisterUserInput,
  SkillGroupInput,
  SupportRequestStatus,
  UpdateEducationInput,
  UpdateProfileInput,
} from './users.types.js';

const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;

const ALLOWED_LEAD_TIMES = new Set([
  '24 hours before interview',
  '12 hours before interview',
  '2 hours before interview',
  '1 hour before interview',
]);

const ALLOWED_SUPPORT_STATUSES = new Set<SupportRequestStatus>([
  'open',
  'in_progress',
  'resolved',
]);

function ensureObject(body: unknown): Record<string, unknown> {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new BadRequestError('Request body must be a JSON object.');
  }
  return body as Record<string, unknown>;
}

function validateBoundedString(
  raw: unknown,
  field: string,
  opts: { min?: number; max: number; required?: boolean }
): string {
  if (typeof raw !== 'string') {
    throw new BadRequestError(`${field} must be a string.`);
  }
  const trimmed = raw.trim();
  if ((opts.required || opts.min) && trimmed.length < (opts.min ?? 1)) {
    throw new BadRequestError(`${field} is required.`);
  }
  if (trimmed.length > opts.max) {
    throw new BadRequestError(`${field} must be at most ${opts.max} characters.`);
  }
  return trimmed;
}

export function validateRegisterInput(body: unknown): RegisterUserInput {
  const obj = ensureObject(body);
  const name = validateBoundedString(obj.name, 'name', { min: 1, max: 100, required: true });
  const email = normalizeAndValidateEmail(obj.email);

  if (
    typeof obj.password !== 'string' ||
    obj.password.length < MIN_PASSWORD_LENGTH ||
    obj.password.length > MAX_PASSWORD_LENGTH
  ) {
    throw new BadRequestError(
      `Password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.`
    );
  }

  const headline =
    obj.headline !== undefined
      ? validateBoundedString(obj.headline, 'headline', { max: 140 })
      : '';
  const location =
    obj.location !== undefined
      ? validateBoundedString(obj.location, 'location', { max: 120 })
      : '';

  return {
    name,
    email,
    password: obj.password,
    headline,
    location,
  };
}

export function validateUserLoginInput(body: unknown): LoginUserInput {
  const obj = ensureObject(body);
  const email = normalizeAndValidateEmail(obj.email);

  if (
    typeof obj.password !== 'string' ||
    obj.password.length === 0 ||
    obj.password.length > MAX_PASSWORD_LENGTH
  ) {
    throw new BadRequestError('Password is required.');
  }

  return { email, password: obj.password };
}

export function validateUserChangePasswordInput(body: unknown): ChangeUserPasswordInput {
  const obj = ensureObject(body);

  let currentPassword: string | undefined;
  if (obj.currentPassword !== undefined) {
    if (typeof obj.currentPassword !== 'string' || obj.currentPassword.length > MAX_PASSWORD_LENGTH) {
      throw new BadRequestError('Current password is invalid.');
    }
    if (obj.currentPassword.length > 0) {
      currentPassword = obj.currentPassword;
    }
  }

  if (
    typeof obj.newPassword !== 'string' ||
    obj.newPassword.length < MIN_PASSWORD_LENGTH ||
    obj.newPassword.length > MAX_PASSWORD_LENGTH
  ) {
    throw new BadRequestError(
      `New password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.`
    );
  }

  if (currentPassword && currentPassword === obj.newPassword) {
    throw new BadRequestError('New password must be different from your current password.');
  }

  return {
    currentPassword,
    newPassword: obj.newPassword,
  };
}

export function validateUpdateProfileInput(body: unknown): UpdateProfileInput {
  const obj = ensureObject(body);
  const result: UpdateProfileInput = {};

  if (obj.name !== undefined) {
    result.name = validateBoundedString(obj.name, 'name', { min: 1, max: 100, required: true });
  }
  if (obj.email !== undefined) {
    result.email = normalizeAndValidateEmail(obj.email);
  }
  if (obj.headline !== undefined) {
    result.headline = validateBoundedString(obj.headline, 'headline', { max: 140 });
  }
  if (obj.location !== undefined) {
    result.location = validateBoundedString(obj.location, 'location', { max: 120 });
  }
  if (obj.inAppReminders !== undefined) {
    if (typeof obj.inAppReminders !== 'boolean') {
      throw new BadRequestError('inAppReminders must be a boolean.');
    }
    result.inAppReminders = obj.inAppReminders;
  }
  if (obj.emailAlerts !== undefined) {
    if (typeof obj.emailAlerts !== 'boolean') {
      throw new BadRequestError('emailAlerts must be a boolean.');
    }
    result.emailAlerts = obj.emailAlerts;
  }
  if (obj.defaultLeadTime !== undefined) {
    if (typeof obj.defaultLeadTime !== 'string' || !ALLOWED_LEAD_TIMES.has(obj.defaultLeadTime)) {
      throw new BadRequestError('defaultLeadTime must be one of the supported reminder intervals.');
    }
    result.defaultLeadTime = obj.defaultLeadTime;
  }
  if (obj.darkMode !== undefined) {
    if (typeof obj.darkMode !== 'boolean') {
      throw new BadRequestError('darkMode must be a boolean.');
    }
    result.darkMode = obj.darkMode;
  }

  if (Object.keys(result).length === 0) {
    throw new BadRequestError('Provide at least one valid profile field to update.');
  }

  return result;
}

export function validateCreateEducationInput(body: unknown): CreateEducationInput {
  const obj = ensureObject(body);
  const degree = validateBoundedString(obj.degree, 'degree', {
    min: 1,
    max: 140,
    required: true,
  });
  const institution = validateBoundedString(obj.institution, 'institution', {
    min: 1,
    max: 140,
    required: true,
  });
  const period =
    obj.period !== undefined && String(obj.period).trim().length > 0
      ? validateBoundedString(obj.period, 'period', { max: 60 })
      : 'Present';
  const details =
    obj.details !== undefined ? validateBoundedString(obj.details, 'details', { max: 300 }) : '';

  return { degree, institution, period, details };
}

export function validateUpdateEducationInput(body: unknown): UpdateEducationInput {
  const obj = ensureObject(body);
  const result: UpdateEducationInput = {};

  if (obj.degree !== undefined) {
    result.degree = validateBoundedString(obj.degree, 'degree', {
      min: 1,
      max: 140,
      required: true,
    });
  }
  if (obj.institution !== undefined) {
    result.institution = validateBoundedString(obj.institution, 'institution', {
      min: 1,
      max: 140,
      required: true,
    });
  }
  if (obj.period !== undefined) {
    const trimmed = validateBoundedString(obj.period, 'period', { max: 60 });
    result.period = trimmed.length > 0 ? trimmed : 'Present';
  }
  if (obj.details !== undefined) {
    result.details = validateBoundedString(obj.details, 'details', { max: 300 });
  }

  if (Object.keys(result).length === 0) {
    throw new BadRequestError('Provide at least one education field to update.');
  }

  return result;
}

export function validateSkillGroupsInput(body: unknown): SkillGroupInput[] {
  const obj = ensureObject(body);
  if (!Array.isArray(obj.skillGroups)) {
    throw new BadRequestError('skillGroups must be an array.');
  }
  if (obj.skillGroups.length > 20) {
    throw new BadRequestError('Cannot store more than 20 skill categories.');
  }

  const seenCategories = new Set<string>();
  return obj.skillGroups.map((entry, idx) => {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new BadRequestError(`skillGroups[${idx}] must be an object.`);
    }
    const raw = entry as Record<string, unknown>;
    const category = validateBoundedString(raw.category, `skillGroups[${idx}].category`, {
      min: 1,
      max: 80,
      required: true,
    });
    const catKey = category.toLowerCase();
    if (seenCategories.has(catKey)) {
      throw new BadRequestError(`Duplicate skill category "${category}".`);
    }
    seenCategories.add(catKey);

    if (!Array.isArray(raw.skills)) {
      throw new BadRequestError(`skillGroups[${idx}].skills must be an array.`);
    }
    if (raw.skills.length > 50) {
      throw new BadRequestError(`Category "${category}" cannot exceed 50 skills.`);
    }

    const dedupedSkills: string[] = [];
    const seenSkills = new Set<string>();
    for (let sIdx = 0; sIdx < raw.skills.length; sIdx += 1) {
      const skill = validateBoundedString(
        raw.skills[sIdx],
        `skillGroups[${idx}].skills[${sIdx}]`,
        { min: 1, max: 60, required: true }
      );
      const skillKey = skill.toLowerCase();
      if (!seenSkills.has(skillKey)) {
        seenSkills.add(skillKey);
        dedupedSkills.push(skill);
      }
    }

    const id =
      typeof raw.id === 'string' && raw.id.trim().length > 0 && raw.id.trim().length <= 64
        ? raw.id.trim()
        : undefined;

    return {
      ...(id ? { id } : {}),
      category,
      skills: dedupedSkills,
    };
  });
}

export function validateCreateSupportRequestInput(body: unknown): CreateSupportRequestInput {
  const obj = ensureObject(body);
  const message = validateBoundedString(obj.message, 'message', {
    min: 5,
    max: 1500,
    required: true,
  });
  const email =
    obj.email !== undefined && String(obj.email).trim().length > 0
      ? normalizeAndValidateEmail(obj.email)
      : undefined;

  return {
    ...(email ? { email } : {}),
    message,
  };
}

export function validateSupportStatusInput(body: unknown): SupportRequestStatus {
  const obj = ensureObject(body);
  if (typeof obj.status !== 'string' || !ALLOWED_SUPPORT_STATUSES.has(obj.status as SupportRequestStatus)) {
    throw new BadRequestError('status must be one of: open, in_progress, resolved.');
  }
  return obj.status as SupportRequestStatus;
}

export function parseTargetUserId(raw: unknown): number | undefined {
  if (raw === undefined || raw === '') {
    return undefined;
  }
  if (typeof raw !== 'string' || !/^\d+$/.test(raw.trim())) {
    throw new BadRequestError('userId must be a positive integer.');
  }
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new BadRequestError('userId must be a positive integer.');
  }
  return parsed;
}
