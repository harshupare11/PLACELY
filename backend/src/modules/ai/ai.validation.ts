import { BadRequestError } from '../../common/errors.js';
import type { InterviewRoundType } from '../interviews/interviews.types.js';
import type { AiPrepContextInput } from './ai.types.js';

const VALID_ROUND_TYPES = new Set<string>([
  'Technical',
  'HR / Culture',
  'Assessment',
  'Portfolio Review',
]);

function validateOptionalBoundedString(
  raw: unknown,
  field: string,
  max: number
): string | undefined {
  if (raw === undefined || raw === null) {
    return undefined;
  }
  if (typeof raw !== 'string') {
    throw new BadRequestError(`${field} must be a string.`);
  }
  const trimmed = raw.trim();
  if (trimmed.length > max) {
    throw new BadRequestError(`${field} must be at most ${max} characters.`);
  }
  return trimmed.length > 0 ? trimmed : undefined;
}

export function validateAiPrepInput(body: unknown): AiPrepContextInput {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new BadRequestError('Request body must be a JSON object.');
  }
  const obj = body as Record<string, unknown>;

  const applicationId = validateOptionalBoundedString(obj.applicationId, 'applicationId', 80);
  const interviewId = validateOptionalBoundedString(obj.interviewId, 'interviewId', 80);

  let roundType: InterviewRoundType | undefined;
  if (obj.roundType !== undefined && obj.roundType !== null && String(obj.roundType) !== '') {
    if (typeof obj.roundType !== 'string' || !VALID_ROUND_TYPES.has(obj.roundType)) {
      throw new BadRequestError(
        'roundType must be one of: Technical, HR / Culture, Assessment, Portfolio Review.'
      );
    }
    roundType = obj.roundType as InterviewRoundType;
  }

  const focus = validateOptionalBoundedString(obj.focus, 'focus', 600);

  if (!applicationId && !interviewId) {
    throw new BadRequestError('Provide applicationId or interviewId to build AI prep context.');
  }

  return {
    ...(applicationId ? { applicationId } : {}),
    ...(interviewId ? { interviewId } : {}),
    ...(roundType ? { roundType } : {}),
    ...(focus ? { focus } : {}),
  };
}

