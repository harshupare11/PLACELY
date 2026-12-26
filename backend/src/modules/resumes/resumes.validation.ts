import { BadRequestError } from '../../common/errors.js';
import type { CreateResumeInput, UpdateResumeInput } from './resumes.types.js';

const ALLOWED_FILE_NAME_PATTERN = /\.(pdf|doc|docx|txt)$/i;
const MAX_DATA_URL_LENGTH = 2_600_000;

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

export function validateCreateResumeInput(body: unknown): CreateResumeInput {
  const obj = ensureObject(body);

  const fileName = validateBoundedString(obj.fileName, 'fileName', {
    min: 1,
    max: 200,
    required: true,
  });
  if (!ALLOWED_FILE_NAME_PATTERN.test(fileName)) {
    throw new BadRequestError('fileName must end with .pdf, .doc, .docx, or .txt.');
  }

  const targetRole =
    obj.targetRole !== undefined && String(obj.targetRole).trim().length > 0
      ? validateBoundedString(obj.targetRole, 'targetRole', { max: 200 })
      : undefined;
  const fileSizeLabel =
    obj.fileSizeLabel !== undefined
      ? validateBoundedString(obj.fileSizeLabel, 'fileSizeLabel', { max: 40 })
      : undefined;

  let dataUrl: string | undefined;
  if (obj.dataUrl !== undefined && obj.dataUrl !== null && String(obj.dataUrl).length > 0) {
    const candidate = validateBoundedString(obj.dataUrl, 'dataUrl', {
      max: MAX_DATA_URL_LENGTH,
    });
    if (!candidate.startsWith('data:')) {
      throw new BadRequestError('dataUrl must be a data: URL produced by the file upload.');
    }
    dataUrl = candidate;
  }

  return {
    fileName,
    ...(targetRole ? { targetRole } : {}),
    ...(fileSizeLabel !== undefined ? { fileSizeLabel } : {}),
    ...(dataUrl ? { dataUrl } : {}),
  };
}

export function validateUpdateResumeInput(body: unknown): UpdateResumeInput {
  const obj = ensureObject(body);
  const result: UpdateResumeInput = {};

  if (obj.targetRole !== undefined) {
    const trimmed = validateBoundedString(obj.targetRole, 'targetRole', { max: 200 });
    result.targetRole = trimmed.length > 0 ? trimmed : 'Targeted resume version';
  }
  if (obj.isPrimary !== undefined) {
    if (typeof obj.isPrimary !== 'boolean' || obj.isPrimary !== true) {
      throw new BadRequestError('isPrimary must be set to true to promote a resume.');
    }
    result.isPrimary = true;
  }

  if (Object.keys(result).length === 0) {
    throw new BadRequestError('Provide targetRole or isPrimary to update a resume.');
  }

  return result;
}

