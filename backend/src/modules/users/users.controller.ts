
import type { Request, Response } from 'express';
import { sendSuccess } from '../../common/http-response.js';
import { getProfileActor } from './users.middleware.js';
import type { UsersService } from './users.service.js';

import {
  parseTargetUserId,
  validateCreateEducationInput,
  validateCreateSupportRequestInput,
  validateRegisterInput,
  validateSkillGroupsInput,
  validateSupportStatusInput,
  validateUpdateEducationInput,
  validateUpdateProfileInput,
  validateUserChangePasswordInput,
  validateUserLoginInput,
} from './users.validation.js';

export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  public register = async (req: Request, res: Response): Promise<void> => {
    const input = validateRegisterInput(req.body);
    const result = await this.usersService.registerUser(input);
    sendSuccess(res, result, 201);
  };

  public login = async (req: Request, res: Response): Promise<void> => {
    const input = validateUserLoginInput(req.body);
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const result = await this.usersService.loginUser(input, clientIp);
    sendSuccess(res, result, 200);
  };

  public logout = async (_req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const result = await this.usersService.logoutUser(actor);
    sendSuccess(res, result, 200);
  };

  public getMe = async (_req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const result = await this.usersService.getAuthenticatedUserProfile(actor);
    sendSuccess(res, result, 200);
  };

  public changePassword = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const input = validateUserChangePasswordInput(req.body);
    const targetUserId = parseTargetUserId(req.query.userId);
    const result = await this.usersService.changePassword(
      actor,
      input,
      targetUserId
    );
    sendSuccess(res, result, 200);
  };

  public listUsers = async (_req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const result = await this.usersService.listUsersForAdmin(actor);
    sendSuccess(res, result, 200);
  };

  public getProfile = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const targetUserId = parseTargetUserId(req.query.userId);
    const result = await this.usersService.getProfile(actor, targetUserId);
    sendSuccess(res, result, 200);
  };

  public updateProfile = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const input = validateUpdateProfileInput(req.body);
    const targetUserId = parseTargetUserId(req.query.userId);
    const result = await this.usersService.updateProfile(
      actor,
      input,
      targetUserId
    );
    sendSuccess(res, result, 200);
  };

  public addEducation = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const input = validateCreateEducationInput(req.body);
    const targetUserId = parseTargetUserId(req.query.userId);
    const result = await this.usersService.addEducation(
      actor,
      input,
      targetUserId
    );
    sendSuccess(res, result, 201);
  };

  public updateEducation = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const input = validateUpdateEducationInput(req.body);
    const targetUserId = parseTargetUserId(req.query.userId);
    const educationId = String(req.params.id || '');
    const result = await this.usersService.updateEducation(
      actor,
      educationId,
      input,
      targetUserId
    );
    sendSuccess(res, result, 200);
  };

  public deleteEducation = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const targetUserId = parseTargetUserId(req.query.userId);
    const educationId = String(req.params.id || '');
    const result = await this.usersService.deleteEducation(
      actor,
      educationId,
      targetUserId
    );
    sendSuccess(res, result, 200);
  };

  public replaceSkillGroups = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const groups = validateSkillGroupsInput(req.body);
    const targetUserId = parseTargetUserId(req.query.userId);
    const result = await this.usersService.replaceSkillGroups(
      actor,
      groups,
      targetUserId
    );
    sendSuccess(res, result, 200);
  };

  public listSupportRequests = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const scope = typeof req.query.scope === 'string'
      ? req.query.scope
      : undefined;
    const requestedUserId = parseTargetUserId(req.query.userId);
    const result = await this.usersService.listSupportRequests(
      actor,
      { scope, requestedUserId }
    );
    sendSuccess(res, result, 200);
  };

  public createSupportRequest = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const input = validateCreateSupportRequestInput(req.body);
    const targetUserId = parseTargetUserId(req.query.userId);
    const result = await this.usersService.createSupportRequest(
      actor,
      input,
      targetUserId
    );
    sendSuccess(res, result, 201);
  };

  public updateSupportRequestStatus = async (
    req: Request,
    res: Response
  ): Promise<void> => {
    const actor = getProfileActor(res);
    const status = validateSupportStatusInput(req.body);
    const requestId = String(req.params.id || '');
    const result = await this.usersService.updateSupportRequestStatus(
      actor,
      requestId,
      status
    );
    sendSuccess(res, result, 200);
  };

  public resetProfile = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const targetUserId = parseTargetUserId(req.query.userId);
    const result = await this.usersService.resetProfile(actor, targetUserId);
    sendSuccess(res, result, 200);
  };
}
