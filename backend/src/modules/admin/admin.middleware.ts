import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { UnauthorizedError } from '../../common/errors.js';
import type { AdminService } from './admin.service.js';
import type { AuthenticatedAdminContext } from './admin.types.js';

export function getAuthenticatedAdmin(res: Response): AuthenticatedAdminContext {
  const admin = res.locals.admin as AuthenticatedAdminContext | undefined;
  if (!admin) {
    throw new UnauthorizedError('Authentication required.', { reason: 'MISSING_SESSION' });
  }
  return admin;
}

export function createRequireAdminMiddleware(adminService: AdminService): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      next(new UnauthorizedError('Authentication required.', { reason: 'MISSING_TOKEN' }));
      return;
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      next(new UnauthorizedError('Authentication required.', { reason: 'MISSING_TOKEN' }));
      return;
    }

    try {
      res.locals.admin = adminService.authenticateToken(token);
      next();
    } catch (err) {
      next(err);
    }
  };
}
