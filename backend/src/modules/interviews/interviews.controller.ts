import type { Request, Response } from 'express';
import { sendSuccess } from '../../common/http-response.js';
import { getProfileActor } from '../users/users.middleware.js';
import { parseTargetUserId } from '../users/users.validation.js';
import type { InterviewsService } from './interviews.service.js';
import {
  validateCreateInterviewInput,
  validateUpdateInterviewInput,
} from './interviews.validation.js';

export class InterviewsController {
  constructor(private readonly service: InterviewsService) {}

  public list = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const targetUserId = parseTargetUserId(req.query.userId);
    const interviews = await this.service.listInterviews(actor, targetUserId);
    sendSuccess(res, { interviews }, 200);
  };

  public stats = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const targetUserId = parseTargetUserId(req.query.userId);
    const stats = await this.service.getStats(actor, targetUserId);
    sendSuccess(res, { stats }, 200);
  };

  public getById = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const targetUserId = parseTargetUserId(req.query.userId);
    const interview = await this.service.getInterview(
      actor,
      String(req.params.id || ''),
      targetUserId
    );
    sendSuccess(res, { interview }, 200);
  };

  public create = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const targetUserId = parseTargetUserId(req.query.userId);
    const input = validateCreateInterviewInput(req.body);
    const result = await this.service.createInterview(actor, input, targetUserId);
    sendSuccess(res, result, 201);
  };

  public update = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const targetUserId = parseTargetUserId(req.query.userId);
    const input = validateUpdateInterviewInput(req.body);
    const interview = await this.service.updateInterview(
      actor,
      String(req.params.id || ''),
      input,
      targetUserId
    );
    sendSuccess(res, { interview }, 200);
  };

  public remove = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const targetUserId = parseTargetUserId(req.query.userId);
    const result = await this.service.deleteInterview(
      actor,
      String(req.params.id || ''),
      targetUserId
    );
    sendSuccess(res, result, 200);
  };

  public reset = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const targetUserId = parseTargetUserId(req.query.userId);
    const result = await this.service.resetInterviews(actor, targetUserId);
    sendSuccess(res, result, 200);
  };
}

