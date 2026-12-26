import { BadRequestError } from '../../common/errors.js';
import { normalizeAndValidateEmail } from '../admin/admin.validation.js';
import type {
  ApplicationSortOption,
  ApplicationStatus,
  CreateApplicationInput,
  CreateChecklistInput,
  CreateNoteInput,
  ListApplicationsQuery,
  RecruiterInfoDto,
  UpdateApplicationInput,
  UpdateChecklistInput,
  UpdateStatusInput,
} from './applications.types.js';

const VALID_STATUSES = new Set<ApplicationStatus>([
  'Applied',
  'Shortlisted',
  'Interview',
  'Selected',
  'Rejected',
]);

const VALID_SORT_OPTIONS = new Set<ApplicationSortOption>([
  'recent',
  'company',
  'followup',
  'status',
]);

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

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

function validateIsoDate(raw: unknown, field: string, required: boolean): string {
  if (raw === undefined || raw === null) {
    if (required) {
      throw new BadRequestError(`${field} is required.`);
    }
    return '';
  }
  if (typeof raw !== 'string') {
    throw new BadRequestError(`${field} must be a date string in YYYY-MM-DD format.`);
  }
  const trimmed = raw.trim();
  if (trimmed === '') {
    if (required) {
      throw new BadRequestError(`${field} is required.`);
    }
    return '';
  }
  if (!ISO_DATE_REGEX.test(trimmed)) {
    throw new BadRequestError(`${field} must use YYYY-MM-DD format.`);
  }
  const [yStr, mStr, dStr] = trimmed.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() + 1 !== month ||
    date.getUTCDate() !== day
  ) {
    throw new BadRequestError(`${field} is not a valid calendar date.`);
  }
  return trimmed;
}

function validateOptionalUrl(raw: unknown): string {
  if (raw === undefined || raw === null) {
    return '';
  }
  const trimmed = validateBoundedString(raw, 'jobUrl', { max: 500 });
  if (trimmed === '') {
    return '';
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new BadRequestError('jobUrl must start with http:// or https://.');
    }
    return trimmed;
  } catch (err) {
    if (err instanceof BadRequestError) throw err;
    throw new BadRequestError('jobUrl must be a valid URL.');
  }
}

function validateStatus(raw: unknown, field = 'status'): ApplicationStatus {
  if (typeof raw !== 'string' || !VALID_STATUSES.has(raw as ApplicationStatus)) {
    throw new BadRequestError(
      `${field} must be one of: Applied, Shortlisted, Interview, Selected, Rejected.`
    );
  }
  return raw as ApplicationStatus;
}

function validateRecruiter(raw: unknown): RecruiterInfoDto | undefined {
  if (raw === undefined || raw === null) {
    return undefined;
  }
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    throw new BadRequestError('recruiter must be an object.');
  }
  const obj = raw as Record<string, unknown>;
  const name = obj.name !== undefined ? validateBoundedString(obj.name, 'recruiter.name', { max: 120 }) : '';
  const role = obj.role !== undefined ? validateBoundedString(obj.role, 'recruiter.role', { max: 120 }) : '';
  const rawEmail = obj.email !== undefined ? validateBoundedString(obj.email, 'recruiter.email', { max: 120 }) : '';
  const email = rawEmail ? normalizeAndValidateEmail(rawEmail) : '';

  if (!name && !role && !email) {
    return undefined;
  }

  return { name, role, email };
}

export function validateListApplicationsQuery(query: Record<string, unknown>): ListApplicationsQuery {
  let status: ApplicationStatus | 'All' = 'All';
  if (query.status !== undefined && query.status !== '' && query.status !== 'All') {
    status = validateStatus(query.status, 'status');
  }

  const q =
    typeof query.q === 'string' ? query.q.trim().slice(0, 120) : '';

  let sort: ApplicationSortOption = 'recent';
  if (query.sort !== undefined && query.sort !== '') {
    if (typeof query.sort !== 'string' || !VALID_SORT_OPTIONS.has(query.sort as ApplicationSortOption)) {
      throw new BadRequestError('sort must be one of: recent, company, followup, status.');
    }
    sort = query.sort as ApplicationSortOption;
  }

  let page: number | undefined;
  if (query.page !== undefined && query.page !== '') {
    if (typeof query.page !== 'string' || !/^\d+$/.test(query.page.trim())) {
      throw new BadRequestError('page must be a positive integer.');
    }
    page = Number.parseInt(query.page.trim(), 10);
    if (page < 1) {
      throw new BadRequestError('page must be at least 1.');
    }
  }

  let limit: number | undefined;
  if (query.limit !== undefined && query.limit !== '') {
    if (typeof query.limit !== 'string' || !/^\d+$/.test(query.limit.trim())) {
      throw new BadRequestError('limit must be an integer between 1 and 100.');
    }
    limit = Number.parseInt(query.limit.trim(), 10);
    if (limit < 1 || limit > 100) {
      throw new BadRequestError('limit must be between 1 and 100.');
    }
  }

  return {
    status,
    q,
    sort,
    ...(page !== undefined ? { page } : {}),
    ...(limit !== undefined ? { limit } : {}),
  };
}

export function validateCreateApplicationInput(body: unknown): CreateApplicationInput {
  const obj = ensureObject(body);

  const company = validateBoundedString(obj.company, 'company', {
    min: 1,
    max: 120,
    required: true,
  });
  const role = validateBoundedString(obj.role, 'role', {
    min: 1,
    max: 140,
    required: true,
  });
  const locationRaw =
    obj.location !== undefined
      ? validateBoundedString(obj.location, 'location', { max: 140 })
      : '';
  const location = locationRaw || 'Remote';
  const appliedDate = validateIsoDate(obj.appliedDate, 'appliedDate', true);
  const followUpDate = validateIsoDate(obj.followUpDate, 'followUpDate', false);
  const status = obj.status !== undefined ? validateStatus(obj.status) : 'Applied';
  const jobUrl = validateOptionalUrl(obj.jobUrl);
  const salaryRange =
    obj.salaryRange !== undefined
      ? validateBoundedString(obj.salaryRange, 'salaryRange', { max: 100 })
      : '';
  const notes =
    obj.notes !== undefined
      ? validateBoundedString(obj.notes, 'notes', { max: 4000 })
      : '';
  const attachedResumeId =
    typeof obj.attachedResumeId === 'string' && obj.attachedResumeId.trim().length > 0
      ? validateBoundedString(obj.attachedResumeId, 'attachedResumeId', { max: 80 })
      : undefined;
  const recruiter = validateRecruiter(obj.recruiter);

  return {
    company,
    role,
    location,
    appliedDate,
    followUpDate,
    status,
    jobUrl,
    salaryRange,
    notes,
    ...(attachedResumeId ? { attachedResumeId } : {}),
    ...(recruiter ? { recruiter } : {}),
  };
}

export function validateUpdateApplicationInput(body: unknown): UpdateApplicationInput {
  const obj = ensureObject(body);
  const result: UpdateApplicationInput = {};

  if (obj.company !== undefined) {
    result.company = validateBoundedString(obj.company, 'company', {
      min: 1,
      max: 120,
      required: true,
    });
  }
  if (obj.role !== undefined) {
    result.role = validateBoundedString(obj.role, 'role', {
      min: 1,
      max: 140,
      required: true,
    });
  }
  if (obj.location !== undefined) {
    const loc = validateBoundedString(obj.location, 'location', { max: 140 });
    result.location = loc || 'Remote';
  }
  if (obj.appliedDate !== undefined) {
    result.appliedDate = validateIsoDate(obj.appliedDate, 'appliedDate', true);
  }
  if (obj.followUpDate !== undefined) {
    result.followUpDate = validateIsoDate(obj.followUpDate, 'followUpDate', false);
  }
  if (obj.status !== undefined) {
    result.status = validateStatus(obj.status);
  }
  if (obj.jobUrl !== undefined) {
    result.jobUrl = validateOptionalUrl(obj.jobUrl);
  }
  if (obj.salaryRange !== undefined) {
    result.salaryRange = validateBoundedString(obj.salaryRange, 'salaryRange', { max: 100 });
  }
  if (obj.notes !== undefined) {
    result.notes = validateBoundedString(obj.notes, 'notes', { max: 4000 });
  }
  if (obj.attachedResumeId !== undefined) {
    if (obj.attachedResumeId === null || obj.attachedResumeId === '') {
      result.attachedResumeId = null;
    } else {
      result.attachedResumeId = validateBoundedString(obj.attachedResumeId, 'attachedResumeId', {
        max: 80,
      });
    }
  }
  if (obj.recruiter !== undefined) {
    if (obj.recruiter === null) {
      result.recruiter = null;
    } else {
      result.recruiter = validateRecruiter(obj.recruiter) ?? null;
    }
  }

  if (Object.keys(result).length === 0) {
    throw new BadRequestError('Provide at least one application field to update.');
  }

  return result;
}

export function validateUpdateStatusInput(body: unknown): UpdateStatusInput {
  const obj = ensureObject(body);
  const status = validateStatus(obj.status);
  const note =
    obj.note !== undefined
      ? validateBoundedString(obj.note, 'note', { max: 500 })
      : undefined;

  return {
    status,
    ...(note ? { note } : {}),
  };
}

export function validateCreateNoteInput(body: unknown): CreateNoteInput {
  const obj = ensureObject(body);
  const text = validateBoundedString(obj.text, 'text', { min: 1, max: 2000, required: true });
  return { text };
}

export function validateCreateChecklistInput(body: unknown): CreateChecklistInput {
  const obj = ensureObject(body);
  const text = validateBoundedString(obj.text, 'text', { min: 1, max: 300, required: true });
  return { text };
}

export function validateUpdateChecklistInput(body: unknown): UpdateChecklistInput {
  const obj = ensureObject(body);
  const result: UpdateChecklistInput = {};

  if (obj.completed !== undefined) {
    if (typeof obj.completed !== 'boolean') {
      throw new BadRequestError('completed must be a boolean.');
    }
    result.completed = obj.completed;
  }

  if (obj.text !== undefined) {
    result.text = validateBoundedString(obj.text, 'text', { min: 1, max: 300, required: true });
  }

  if (result.completed === undefined && result.text === undefined) {
    throw new BadRequestError('Provide completed or text to update checklist item.');
  }

  return result;
}
