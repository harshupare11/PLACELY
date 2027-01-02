import type { Request, Response } from 'express';
import { sendSuccess } from '../../common/http-response.js';
import { getProfileActor } from '../users/users.middleware.js';
import { parseTargetUserId } from '../users/users.validation.js';
import type { ResumesService } from './resumes.service.js';
import {
  validateCreateResumeInput,
  validateUpdateResumeInput,
} from './resumes.validation.js';

export class ResumesController {
  constructor(private readonly service: ResumesService) {}

  public list = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const targetUserId = parseTargetUserId(req.query.userId);
    const resumes = await this.service.listResumes(actor, targetUserId);
    sendSuccess(res, { resumes }, 200);
  };

  public getContent = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const targetUserId = parseTargetUserId(req.query.userId);
    const resume = await this.service.getResumeContent(
      actor,
      String(req.params.id || ''),
      targetUserId
    );
    sendSuccess(res, { resume }, 200);
  };

  public create = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const targetUserId = parseTargetUserId(req.query.userId);
    const input = validateCreateResumeInput(req.body);
    const resume = await this.service.createResume(actor, input, targetUserId);
    sendSuccess(res, { resume }, 201);
  };

  public update = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const targetUserId = parseTargetUserId(req.query.userId);
    const input = validateUpdateResumeInput(req.body);
    const resumes = await this.service.updateResume(
      actor,
      String(req.params.id || ''),
      input,
      targetUserId
    );
    sendSuccess(res, { resumes }, 200);
  };

  public remove = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const targetUserId = parseTargetUserId(req.query.userId);
    const resumes = await this.service.deleteResume(
      actor,
      String(req.params.id || ''),
      targetUserId
    );
    sendSuccess(res, { resumes }, 200);
  };

  public reset = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const targetUserId = parseTargetUserId(req.query.userId);
    const resumes = await this.service.resetResumes(actor, targetUserId);
    sendSuccess(res, { resumes }, 200);
  };
}

