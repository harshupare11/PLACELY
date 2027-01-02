import type { Request, Response } from 'express';
import { sendSuccess } from '../../common/http-response.js';
import { getProfileActor } from '../users/users.middleware.js';
import { parseTargetUserId } from '../users/users.validation.js';
import type { ApplicationsService } from './applications.service.js';
import {
  validateCreateApplicationInput,
  validateCreateChecklistInput,
  validateCreateNoteInput,
  validateListApplicationsQuery,
  validateUpdateApplicationInput,
  validateUpdateChecklistInput,
  validateUpdateStatusInput,
} from './applications.validation.js';

export class ApplicationsController {
  constructor(private readonly service: ApplicationsService) {}

  public list = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const targetUserId = parseTargetUserId(req.query.userId);
    const query = validateListApplicationsQuery(req.query as Record<string, unknown>);
    const result = await this.service.listApplications(actor, query, targetUserId);
    sendSuccess(res, result, 200);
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
    const applicationId = String(req.params.id || '');
    const application = await this.service.getApplication(actor, applicationId, targetUserId);
    sendSuccess(res, { application }, 200);
  };

  public create = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const targetUserId = parseTargetUserId(req.query.userId);
    const input = validateCreateApplicationInput(req.body);
    const application = await this.service.createApplication(actor, input, targetUserId);
    sendSuccess(res, { application }, 201);
  };

  public update = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const targetUserId = parseTargetUserId(req.query.userId);
    const applicationId = String(req.params.id || '');
    const input = validateUpdateApplicationInput(req.body);
    const application = await this.service.updateApplication(
      actor,
      applicationId,
      input,
      targetUserId
    );
    sendSuccess(res, { application }, 200);
  };

  public updateStatus = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const targetUserId = parseTargetUserId(req.query.userId);
    const applicationId = String(req.params.id || '');
    const input = validateUpdateStatusInput(req.body);
    const application = await this.service.updateStatus(
      actor,
      applicationId,
      input.status,
      input.note,
      targetUserId
    );
    sendSuccess(res, { application }, 200);
  };

  public remove = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const targetUserId = parseTargetUserId(req.query.userId);
    const applicationId = String(req.params.id || '');
    const result = await this.service.deleteApplication(actor, applicationId, targetUserId);
    sendSuccess(res, result, 200);
  };

  public addNote = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const targetUserId = parseTargetUserId(req.query.userId);
    const applicationId = String(req.params.id || '');
    const input = validateCreateNoteInput(req.body);
    const result = await this.service.addNote(actor, applicationId, input.text, targetUserId);
    sendSuccess(res, result, 201);
  };

  public deleteNote = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const targetUserId = parseTargetUserId(req.query.userId);
    const applicationId = String(req.params.id || '');
    const noteId = String(req.params.noteId || '');
    const result = await this.service.deleteNote(
      actor,
      applicationId,
      noteId,
      targetUserId
    );
    sendSuccess(res, result, 200);
  };

  public addChecklistItem = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const targetUserId = parseTargetUserId(req.query.userId);
    const applicationId = String(req.params.id || '');
    const input = validateCreateChecklistInput(req.body);
    const result = await this.service.addChecklistItem(
      actor,
      applicationId,
      input.text,
      targetUserId
    );
    sendSuccess(res, result, 201);
  };

  public updateChecklistItem = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const targetUserId = parseTargetUserId(req.query.userId);
    const applicationId = String(req.params.id || '');
    const itemId = String(req.params.itemId || '');
    const input = validateUpdateChecklistInput(req.body);
    const result = await this.service.updateChecklistItem(
      actor,
      applicationId,
      itemId,
      input,
      targetUserId
    );
    sendSuccess(res, result, 200);
  };

  public deleteChecklistItem = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const targetUserId = parseTargetUserId(req.query.userId);
    const applicationId = String(req.params.id || '');
    const itemId = String(req.params.itemId || '');
    const result = await this.service.deleteChecklistItem(
      actor,
      applicationId,
      itemId,
      targetUserId
    );
    sendSuccess(res, result, 200);
  };

  public reset = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const targetUserId = parseTargetUserId(req.query.userId);
    const result = await this.service.resetApplications(actor, targetUserId);
    sendSuccess(res, result, 200);
  };
}
