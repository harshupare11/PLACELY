import { GoogleGenAI } from '@google/genai';
import { ServiceUnavailableError } from '../../common/errors.js';
import type { Logger } from '../../common/logger.js';
import type { AiInterviewPrepResultDto, AiPrepContext, AiRuntimeConfig, AiStatusDto } from './ai.types.js';

const MAX_NOTES_LENGTH = 4000;
const MAX_QUESTIONS = 8;

function truncate(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

export class AiService {
  private client: GoogleGenAI | null = null;

  constructor(
    private readonly runtimeConfig: AiRuntimeConfig,
    private readonly logger: Logger
  ) {}

  public getStatus(): AiStatusDto {
    return {
      enabled: this.runtimeConfig.apiKey.length > 0,
      model: this.runtimeConfig.model,
    };
  }

  private ensureClient(): GoogleGenAI {
    if (this.runtimeConfig.apiKey.length === 0) {
      throw new ServiceUnavailableError(
        'AI assistance is disabled because the GEMINI_API_KEY server secret is not configured.',
        { reason: 'AI_DISABLED' }
      );
    }
    if (!this.client) {
      this.client = new GoogleGenAI({ apiKey: this.runtimeConfig.apiKey });
    }
    return this.client;
  }

  private buildPrompt(context: AiPrepContext): string {
    return [
      'You are an expert interview coach for a job seeker.',
      `Company: ${context.company}`,
      `Role: ${context.role}`,
      `Work location / mode: ${context.location}`,
      `Interview round type: ${context.roundType}`,
      context.recruiterName ? `Recruiter contact: ${context.recruiterName} (${context.recruiterRole})` : '',
      context.notes ? `Candidate notes about the application: ${context.notes}` : '',
      context.existingPrepNotes
        ? `Existing preparation notes: ${context.existingPrepNotes}`
        : '',
      context.focus ? `Extra focus requested by the candidate: ${context.focus}` : '',
      '',
      'Produce two sections using exactly these markers:',
      'PREP_NOTES:',
      '6 concise, actionable bullet points (each starting with "- ") covering review topics, talking points, and pitfalls for this round.',
      'QUESTIONS:',
      '5 insightful questions the candidate should ask the interviewer, one per line, each starting with "- ".',
      'Use plain text only, no markdown headers.',
    ]
      .filter((line) => line !== '')
      .join('\n');
  }

  private parseModelOutput(raw: string): AiInterviewPrepResultDto {
    const normalized = raw.replace(/\r\n/g, '\n').trim();
    const questionsMarkerIndex = normalized.toUpperCase().lastIndexOf('QUESTIONS:');
    const notesSection =
      questionsMarkerIndex >= 0
        ? normalized.slice(0, questionsMarkerIndex)
        : normalized;
    const questionsSection =
      questionsMarkerIndex >= 0
        ? normalized.slice(normalized.indexOf(':', questionsMarkerIndex) + 1)
        : '';

    const notes = truncate(
      notesSection
        .replace(/^PREP_NOTES:\s*/i, '')
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.length > 0)
        .join('\n'),
      MAX_NOTES_LENGTH
    );

    const questions = questionsSection
      .split('\n')
      .map((line) => line.replace(/^[-*]\s*/, '').trim())
      .filter((line) => line.length > 0)
      .slice(0, MAX_QUESTIONS);

    return {
      notes,
      questions,
      source: 'gemini',
    };
  }

  public async generateInterviewPrep(context: AiPrepContext): Promise<AiInterviewPrepResultDto> {
    const client = this.ensureClient();

    let raw = '';
    try {
      const response = await client.models.generateContent({
        model: this.runtimeConfig.model,
        contents: this.buildPrompt(context),
      });
      raw = response.text ?? '';
    } catch (err) {
      this.logger.warn('Gemini prep generation failed', {
        model: this.runtimeConfig.model,
        error: err instanceof Error ? err.message : String(err),
      });
      throw new ServiceUnavailableError(
        'The AI prep service could not complete the request. Please retry in a moment.',
        { reason: 'AI_REQUEST_FAILED' }
      );
    }

    if (raw.trim().length === 0) {
      throw new ServiceUnavailableError('The AI prep service returned an empty response.', {
        reason: 'AI_EMPTY_RESPONSE',
      });
    }

    return this.parseModelOutput(raw);
  }
}

