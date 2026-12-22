import type { Request, Response } from 'express';
import { sendSuccess } from '../../common/http-response.js';
import { getAuthenticatedAdmin } from './admin.middleware.js';
import type { AdminService } from './admin.service.js';
import {
  parseAuditLogLimit,
  validateChangePasswordInput,
  validateLoginInput,
  validateSetupInput,
  validateUpdateConfigInput,
} from './admin.validation.js';

export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  public getStatus = async (_req: Request, res: Response): Promise<void> => {
    const status = this.adminService.getStatus();
    sendSuccess(res, status, 200);
  };

  public setup = async (req: Request, res: Response): Promise<void> => {
    const input = validateSetupInput(req.body);
    const result = this.adminService.setupAdmin(input);
    sendSuccess(res, result, 201);
  };

  public login = async (req: Request, res: Response): Promise<void> => {
    const input = validateLoginInput(req.body);
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const result = this.adminService.loginAdmin(input, clientIp);
    sendSuccess(res, result, 200);
  };

  public logout = async (_req: Request, res: Response): Promise<void> => {
    const admin = getAuthenticatedAdmin(res);
    const result = this.adminService.logoutAdmin(admin);
    sendSuccess(res, result, 200);
  };

  public getSession = async (req: Request, res: Response): Promise<void> => {
    const admin = getAuthenticatedAdmin(res);
    const limit = parseAuditLogLimit(req.query.limit, 50);
    const session = this.adminService.getSession(admin.email, limit);
    sendSuccess(res, session, 200);
  };

  public updateConfig = async (req: Request, res: Response): Promise<void> => {
    const admin = getAuthenticatedAdmin(res);
    const input = validateUpdateConfigInput(req.body);
    const result = this.adminService.updateConfig(admin.email, input);
    sendSuccess(res, result, 200);
  };

  public changePassword = async (req: Request, res: Response): Promise<void> => {
    const admin = getAuthenticatedAdmin(res);
    const input = validateChangePasswordInput(req.body);
    const result = this.adminService.changePassword(admin.email, input);
    sendSuccess(res, result, 200);
  };

  public listAuditLogs = async (req: Request, res: Response): Promise<void> => {
    const limit = parseAuditLogLimit(req.query.limit, 50);
    const result = this.adminService.listAuditLogs(limit);
    sendSuccess(res, result, 200);
  };

  public clearAuditLogs = async (_req: Request, res: Response): Promise<void> => {
    const admin = getAuthenticatedAdmin(res);
    const result = this.adminService.clearAuditLogs(admin.email);
    sendSuccess(res, result, 200);
  };
}
