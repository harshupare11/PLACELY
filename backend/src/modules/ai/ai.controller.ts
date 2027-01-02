import type { Request, Response } from 'express';
import { NotFoundError } from '../../common/errors.js';
import { sendSuccess } from '../../common/http-response.js';
import type { ApplicationsMongoRepository } from '../applications/applications.mongodb.repository.js';
import { getProfileActor } from '../users/users.middleware.js';
import { parseTargetUserId } from '../users/users.validation.js';
import type { InterviewsMongoRepository } from '../interviews/interviews.mongodb.repository.js';
import type { AiService } from './ai.service.js';
import type { AiPrepContext } from './ai.types.js';
import { validateAiPrepInput } from './ai.validation.js';

export class AiController {
  constructor(
    private readonly service: AiService,
    private readonly applicationsRepository: ApplicationsMongoRepository,
    private readonly interviewsRepository: InterviewsMongoRepository
  ) {}

  public status = async (_req: Request, res: Response): Promise<void> => {
    sendSuccess(res, { ai: this.service.getStatus() }, 200);
  };

  public interviewPrep = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const targetUserId =
      actor.kind === 'admin'
        ? parseTargetUserId(req.query.userId) ?? actor.targetUserId
        : actor.userId;

    const input = validateAiPrepInput(req.body);

    const context: AiPrepContext = {
      company: '',
      role: '',
      location: '',
      notes: '',
      recruiterName: '',
      recruiterRole: '',
      roundType: input.roundType ?? 'Technical',
      focus: input.focus ?? '',
      existingPrepNotes: '',
    };

    if (input.interviewId) {
      const interview = await this.interviewsRepository.getInterviewById(
        targetUserId,
        input.interviewId
      );
      context.company = interview.company;
      context.role = interview.role;
      context.location = interview.locationOrMode;
      context.roundType = input.roundType ?? interview.roundType;
      context.existingPrepNotes = interview.prepNotes;
      context.notes = '';
    } else if (input.applicationId) {
      const application = await this.applicationsRepository.getApplicationById(
        targetUserId,
        input.applicationId
      );
      context.company = application.company;
      context.role = application.role;
      context.location = application.location;
      context.notes = application.notes;
      context.recruiterName = application.recruiter?.name ?? '';
      context.recruiterRole = application.recruiter?.role ?? '';
    } else {
      throw new NotFoundError('Provide applicationId or interviewId to build AI prep context.');
    }

    const prep = await this.service.generateInterviewPrep(context);
    sendSuccess(res, { prep }, 200);
  };
}

