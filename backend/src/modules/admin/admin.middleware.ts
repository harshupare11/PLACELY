import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { ForbiddenError, UnauthorizedError } from '../../common/errors.js';
import {
  CSRF_HEADER_NAME,
  hasValidCsrfHeader,
  isMutatingRequest,
  readAdminSessionCookieToken,
} from '../../common/session-cookie.js';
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
    void (async () => {
      try {
        const authHeader = req.headers.authorization || '';
        let token = '';

        if (authHeader.startsWith('Bearer ')) {
          token = authHeader.slice(7).trim();
        } else {
          // Browser sessions rely on the HttpOnly admin session cookie.
          token = readAdminSessionCookieToken(req);
          if (token && isMutatingRequest(req) && !hasValidCsrfHeader(req)) {
            throw new ForbiddenError(
              'Cookie-authenticated requests must include the CSRF header.',
              { reason: 'CSRF_VALIDATION_FAILED', header: CSRF_HEADER_NAME }
            );
          }
        }

        if (!token) {
          throw new UnauthorizedError('Authentication required.', {
            reason: 'MISSING_TOKEN',
          });
        }

        res.locals.admin = await adminService.authenticateToken(token);
        next();
      } catch (err) {
        next(err);
      }
    })();
  };
}
