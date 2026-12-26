import { BadRequestError } from '../../common/errors.js';
import type {
  CreateInterviewInput,
  InterviewFormat,
  InterviewReminderLeadTime,
  InterviewRoundType,
  UpdateInterviewInput,
} from './interviews.types.js';

const VALID_ROUND_TYPES = new Set<InterviewRoundType>([
  'Technical',
  'HR / Culture',
  'Assessment',
  'Portfolio Review',
]);

const VALID_FORMATS = new Set<InterviewFormat>(['Video', 'In-person', 'Take-home']);

const VALID_LEAD_TIMES = new Set<InterviewReminderLeadTime>([
  '1 hour before',
  '2 hours before',
  '1 day before',
  '2 days before',
]);

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const ISO_TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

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

function validateOptionalText(raw: unknown, field: string, max: number): string | undefined {
  if (raw === undefined || raw === null) {
    return undefined;
  }
  return validateBoundedString(raw, field, { max });
}

function validateRoundType(raw: unknown): InterviewRoundType {
  if (
    typeof raw !== 'string' ||
    !VALID_ROUND_TYPES.has(raw as InterviewRoundType)
  ) {
    throw new BadRequestError(
      'roundType must be one of: Technical, HR / Culture, Assessment, Portfolio Review.'
    );
  }
  return raw as InterviewRoundType;
}

function validateFormat(raw: unknown): InterviewFormat {
  if (typeof raw !== 'string' || !VALID_FORMATS.has(raw as InterviewFormat)) {
    throw new BadRequestError('format must be one of: Video, In-person, Take-home.');
  }
  return raw as InterviewFormat;
}

function validateLeadTime(raw: unknown): InterviewReminderLeadTime {
  if (
    typeof raw !== 'string' ||
    !VALID_LEAD_TIMES.has(raw as InterviewReminderLeadTime)
  ) {
    throw new BadRequestError(
      'reminderLeadTime must be one of: 1 hour before, 2 hours before, 1 day before, 2 days before.'
    );
  }
  return raw as InterviewReminderLeadTime;
}

function validateIsoDate(raw: unknown, field: string): string {
  if (typeof raw !== 'string') {
    throw new BadRequestError(`${field} must be a date string in YYYY-MM-DD format.`);
  }
  const trimmed = raw.trim();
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

function validateTime(raw: unknown): string {
  if (typeof raw !== 'string' || !ISO_TIME_REGEX.test(raw.trim())) {
    throw new BadRequestError('scheduledTime must use 24-hour HH:MM format.');
  }
  return raw.trim();
}

function validateOptionalUrl(raw: unknown, field: string): string | undefined {
  if (raw === undefined || raw === null) {
    return undefined;
  }
  const trimmed = validateBoundedString(raw, field, { max: 500 });
  if (trimmed === '') {
    return undefined;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new BadRequestError(`${field} must start with http:// or https://.`);
    }
    return trimmed;
  } catch (err) {
    if (err instanceof BadRequestError) throw err;
    throw new BadRequestError(`${field} must be a valid URL.`);
  }
}

export function validateCreateInterviewInput(body: unknown): CreateInterviewInput {
  const obj = ensureObject(body);

  const applicationId = validateBoundedString(obj.applicationId, 'applicationId', {
    min: 1,
    max: 80,
    required: true,
  });
  const roundType = validateRoundType(obj.roundType);
  const format = validateFormat(obj.format);
  const scheduledDate = validateIsoDate(obj.scheduledDate, 'scheduledDate');
  const scheduledTime = validateTime(obj.scheduledTime);

  const locationOrMode = validateOptionalText(obj.locationOrMode, 'locationOrMode', 140);
  const actionUrl = validateOptionalUrl(obj.actionUrl, 'actionUrl');
  const reminderLeadTime =
    obj.reminderLeadTime !== undefined
      ? validateLeadTime(obj.reminderLeadTime)
      : undefined;
  const interviewerInfo = validateOptionalText(obj.interviewerInfo, 'interviewerInfo', 400);
  const prepNotes = validateOptionalText(obj.prepNotes, 'prepNotes', 4000);

  let reminderEnabled: boolean | undefined;
  if (obj.reminderEnabled !== undefined) {
    if (typeof obj.reminderEnabled !== 'boolean') {
      throw new BadRequestError('reminderEnabled must be a boolean.');
    }
    reminderEnabled = obj.reminderEnabled;
  }

  return {
    applicationId,
    roundType,
    format,
    scheduledDate,
    scheduledTime,
    ...(locationOrMode ? { locationOrMode } : {}),
    ...(actionUrl ? { actionUrl } : {}),
    ...(reminderLeadTime ? { reminderLeadTime } : {}),
    ...(interviewerInfo !== undefined ? { interviewerInfo } : {}),
    ...(prepNotes !== undefined ? { prepNotes } : {}),
    ...(reminderEnabled !== undefined ? { reminderEnabled } : {}),
  };
}

export function validateUpdateInterviewInput(body: unknown): UpdateInterviewInput {
  const obj = ensureObject(body);
  const result: UpdateInterviewInput = {};

  if (obj.roundType !== undefined) {
    result.roundType = validateRoundType(obj.roundType);
  }
  if (obj.format !== undefined) {
    result.format = validateFormat(obj.format);
  }
  if (obj.scheduledDate !== undefined) {
    result.scheduledDate = validateIsoDate(obj.scheduledDate, 'scheduledDate');
  }
  if (obj.scheduledTime !== undefined) {
    result.scheduledTime = validateTime(obj.scheduledTime);
  }
  if (obj.locationOrMode !== undefined) {
    result.locationOrMode = validateOptionalText(obj.locationOrMode, 'locationOrMode', 140);
  }
  if (obj.actionUrl !== undefined) {
    result.actionUrl = validateOptionalUrl(obj.actionUrl, 'actionUrl') ?? '';
  }
  if (obj.reminderLeadTime !== undefined) {
    result.reminderLeadTime = validateLeadTime(obj.reminderLeadTime);
  }
  if (obj.interviewerInfo !== undefined) {
    result.interviewerInfo = validateOptionalText(
      obj.interviewerInfo,
      'interviewerInfo',
      400
    );
  }
  if (obj.prepNotes !== undefined) {
    result.prepNotes = validateOptionalText(obj.prepNotes, 'prepNotes', 4000);
  }
  if (obj.reminderEnabled !== undefined) {
    if (typeof obj.reminderEnabled !== 'boolean') {
      throw new BadRequestError('reminderEnabled must be a boolean.');
    }
    result.reminderEnabled = obj.reminderEnabled;
  }

  if (Object.keys(result).length === 0) {
    throw new BadRequestError('Provide at least one interview field to update.');
  }

  return result;
}

