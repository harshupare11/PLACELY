import type { Request, Response } from 'express';
import { sendSuccess } from '../../common/http-response.js';
import { CSRF_HEADER_NAME } from '../../common/session-cookie.js';
import { getAuthenticatedAdmin } from './admin.middleware.js';
import type { AdminService } from './admin.service.js';
import {
  parseAuditLogLimit,
  validateChangePasswordInput,
  validateLoginInput,
  validateSetupInput,
  validateUpdateConfigInput,
} from './admin.validation.js';

export interface AdminSessionCookieOptions {
  name: string;
  maxAgeMs: number;
  secure: boolean;
}

export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly sessionCookie: AdminSessionCookieOptions
  ) {}

  private issueSessionCookie(res: Response, token: string): void {
    res.cookie(this.sessionCookie.name, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.sessionCookie.secure,
      maxAge: this.sessionCookie.maxAgeMs,
      path: '/',
    });
  }

  private clearSessionCookie(res: Response): void {
    res.clearCookie(this.sessionCookie.name, {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.sessionCookie.secure,
      path: '/',
    });
  }

  public getStatus = async (_req: Request, res: Response): Promise<void> => {
    const status = await this.adminService.getStatus();
    sendSuccess(res, status, 200);
  };

  public setup = async (req: Request, res: Response): Promise<void> => {
    const input = validateSetupInput(req.body);
    const result = await this.adminService.setupAdmin(input);
    this.issueSessionCookie(res, result.token);
    sendSuccess(res, result, 201);
  };

  public login = async (req: Request, res: Response): Promise<void> => {
    const input = validateLoginInput(req.body);
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const result = await this.adminService.loginAdmin(input, clientIp);
    this.issueSessionCookie(res, result.token);
    sendSuccess(res, result, 200);
  };

  public logout = async (_req: Request, res: Response): Promise<void> => {
    const admin = getAuthenticatedAdmin(res);
    const result = await this.adminService.logoutAdmin(admin);
    this.clearSessionCookie(res);
    sendSuccess(res, { ...result, csrfHeader: CSRF_HEADER_NAME }, 200);
  };

  public getSession = async (req: Request, res: Response): Promise<void> => {
    const admin = getAuthenticatedAdmin(res);
    const limit = parseAuditLogLimit(req.query.limit, 50);
    const session = await this.adminService.getSession(admin.email, limit);
    sendSuccess(res, session, 200);
  };

  public updateConfig = async (req: Request, res: Response): Promise<void> => {
    const admin = getAuthenticatedAdmin(res);
    const input = validateUpdateConfigInput(req.body);
    const result = await this.adminService.updateConfig(admin.email, input);
    sendSuccess(res, result, 200);
  };

  public changePassword = async (req: Request, res: Response): Promise<void> => {
    const admin = getAuthenticatedAdmin(res);
    const input = validateChangePasswordInput(req.body);
    const result = await this.adminService.changePassword(admin.email, input);
    sendSuccess(res, result, 200);
  };

  public listAuditLogs = async (req: Request, res: Response): Promise<void> => {
    const limit = parseAuditLogLimit(req.query.limit, 50);
    const result = await this.adminService.listAuditLogs(limit);
    sendSuccess(res, result, 200);
  };

  public clearAuditLogs = async (_req: Request, res: Response): Promise<void> => {
    const admin = getAuthenticatedAdmin(res);
    const result = await this.adminService.clearAuditLogs(admin.email);
    sendSuccess(res, result, 200);
  };
}
