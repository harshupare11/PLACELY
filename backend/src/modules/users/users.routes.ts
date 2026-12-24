import { Router } from 'express';
import { asyncHandler } from '../../common/async-handler.js';
import type { Logger } from '../../common/logger.js';
import type { AppConfig } from '../../config/env.js';
import type { DatabaseClient } from '../../database/client.js';
import type { AdminService } from '../admin/admin.service.js';
import { UsersController } from './users.controller.js';
import { createProfileAuthMiddleware } from './users.middleware.js';
import { UsersRepository } from './users.repository.js';
import { UsersService } from './users.service.js';

export interface CreateUsersModuleDeps {
  config: AppConfig;
  logger: Logger;
  dbClient: DatabaseClient;
  adminService: AdminService;
}

export function createUsersModule({
  config,
  logger,
  dbClient,
  adminService,
}: CreateUsersModuleDeps): {
  usersRouter: Router;
  profileRouter: Router;
  service: UsersService;
} {
  const repository = new UsersRepository(dbClient);
  const service = new UsersService(
    repository,
    config.user,
    adminService,
    logger.child({ module: 'users' })
  );
  const controller = new UsersController(service);

  const requireUserToken = createProfileAuthMiddleware(service, {
    requireToken: true,
    userOnly: true,
  });
  const requireAdminToken = createProfileAuthMiddleware(service, {
    requireToken: true,
    adminOnly: true,
  });
  const allowWorkspaceOrAuth = createProfileAuthMiddleware(service, {
    requireToken: false,
  });

  const usersRouter = Router();
  usersRouter.post('/register', asyncHandler(controller.register));
  usersRouter.post('/login', asyncHandler(controller.login));
  usersRouter.post('/logout', requireUserToken, asyncHandler(controller.logout));
  usersRouter.get('/me', requireUserToken, asyncHandler(controller.getMe));
  usersRouter.post(
    '/change-password',
    allowWorkspaceOrAuth,
    asyncHandler(controller.changePassword)
  );
  usersRouter.get('/', requireAdminToken, asyncHandler(controller.listUsers));

  const profileRouter = Router();
  profileRouter.get('/', allowWorkspaceOrAuth, asyncHandler(controller.getProfile));
  profileRouter.patch('/', allowWorkspaceOrAuth, asyncHandler(controller.updateProfile));
  profileRouter.post('/reset', allowWorkspaceOrAuth, asyncHandler(controller.resetProfile));

  profileRouter.post('/education', allowWorkspaceOrAuth, asyncHandler(controller.addEducation));
  profileRouter.patch(
    '/education/:id',
    allowWorkspaceOrAuth,
    asyncHandler(controller.updateEducation)
  );
  profileRouter.delete(
    '/education/:id',
    allowWorkspaceOrAuth,
    asyncHandler(controller.deleteEducation)
  );

  profileRouter.put('/skills', allowWorkspaceOrAuth, asyncHandler(controller.replaceSkillGroups));

  profileRouter.get(
    '/support-requests',
    allowWorkspaceOrAuth,
    asyncHandler(controller.listSupportRequests)
  );
  profileRouter.post(
    '/support-requests',
    allowWorkspaceOrAuth,
    asyncHandler(controller.createSupportRequest)
  );
  profileRouter.patch(
    '/support-requests/:id',
    requireAdminToken,
    asyncHandler(controller.updateSupportRequestStatus)
  );

  return { usersRouter, profileRouter, service };
}
