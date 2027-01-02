
import type {
  NextFunction,
  Request,
  RequestHandler,
  Response,
} from 'express';

import {
  ForbiddenError,
  UnauthorizedError,
} from '../../common/errors.js';
import {
  CSRF_HEADER_NAME,
  hasValidCsrfHeader,
  isMutatingRequest,
  readAdminSessionCookieToken,
} from '../../common/session-cookie.js';

import type { UsersService } from './users.service.js';
import type { ProfileActor } from './users.types.js';
import { parseTargetUserId } from './users.validation.js';

export function getProfileActor(res: Response): ProfileActor {
  const actor = res.locals.profileActor as ProfileActor | undefined;

  if (!actor) {
    throw new UnauthorizedError('Authentication required.', {
      reason: 'MISSING_SESSION',
    });
  }

  return actor;
}

/**
 * Resolves the caller's role:
 * - User bearer token
 * - Admin bearer token
 * - Default workspace when login is not required
 */
export function createProfileAuthMiddleware(
  usersService: UsersService,
  options: {
    requireToken: boolean;
    adminOnly?: boolean;
    userOnly?: boolean;
  }
): RequestHandler {
  return (
    req: Request,
    res: Response,
    next: NextFunction
  ): void => {
    void (async () => {
      try {
        const requestedUserId = parseTargetUserId(req.query.userId);
        const authHeader = req.headers.authorization || '';

        if (authHeader.length > 0) {
          if (!authHeader.startsWith('Bearer ')) {
            throw new UnauthorizedError(
              'Invalid authorization header format.',
              { reason: 'INVALID_HEADER' }
            );
          }

          const token = authHeader.slice(7).trim();

          if (!token) {
            throw new UnauthorizedError(
              'Authentication required.',
              { reason: 'MISSING_TOKEN' }
            );
          }

          const actor = await usersService.authenticateBearerToken(
            token,
            requestedUserId
          );

          if (options.adminOnly && actor.kind !== 'admin') {
            throw new ForbiddenError(
              'Administrator privileges are required.'
            );
          }

          if (options.userOnly && actor.kind !== 'user') {
            throw new ForbiddenError(
              'User session token is required.'
            );
          }

          res.locals.profileActor = actor;
          next();
          return;
        }

        const adminCookieToken = readAdminSessionCookieToken(req);

        if (adminCookieToken.length > 0) {
          if (isMutatingRequest(req) && !hasValidCsrfHeader(req)) {
            throw new ForbiddenError(
              'Cookie-authenticated requests must include the CSRF header.',
              { reason: 'CSRF_VALIDATION_FAILED', header: CSRF_HEADER_NAME }
            );
          }

          const actor = await usersService.authenticateBearerToken(
            adminCookieToken,
            requestedUserId
          );

          if (options.adminOnly && actor.kind !== 'admin') {
            throw new ForbiddenError(
              'Administrator privileges are required.'
            );
          }

          if (options.userOnly && actor.kind !== 'user') {
            throw new ForbiddenError(
              'User session token is required.'
            );
          }

          res.locals.profileActor = actor;
          next();
          return;
        }

        if (options.requireToken) {
          throw new UnauthorizedError(
            'Authentication required.',
            { reason: 'MISSING_TOKEN' }
          );
        }

        if (await usersService.isLoginRequiredOnLaunch()) {
          throw new UnauthorizedError(
            'Workspace access requires authentication when launch gate is enabled.',
            { reason: 'LAUNCH_GATE_ENABLED' }
          );
        }

        if (
          requestedUserId !== undefined &&
          requestedUserId !== 1
        ) {
          throw new ForbiddenError(
            'Authentication is required to access another user profile.'
          );
        }

        res.locals.profileActor = {
          kind: 'workspace',
          userId: 1,
          role: 'workspace',
        } satisfies ProfileActor;

        next();
      } catch (error) {
        next(error);
      }
    })();
  };
}
