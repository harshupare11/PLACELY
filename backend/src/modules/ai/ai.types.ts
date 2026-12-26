import type { InterviewRoundType } from '../interviews/interviews.types.js';

export interface AiStatusDto {
  enabled: boolean;
  model: string;
}
export interface AiPrepContextInput {
  applicationId?: string;
  interviewId?: string;
  roundType?: InterviewRoundType;
  focus?: string;
}

export interface AiPrepContext {
  company: string;
  role: string;
  location: string;
  notes: string;
  recruiterName: string;
  recruiterRole: string;
  roundType: string;
  focus: string;
  existingPrepNotes: string;
}

export interface AiInterviewPrepResultDto {
  notes: string;
  questions: string[];
  source: 'gemini';
}

export type { AiRuntimeConfig } from '../../config/env.js';

