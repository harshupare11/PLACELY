import { Router } from 'express';
import { asyncHandler } from '../../common/async-handler.js';
import type { Logger } from '../../common/logger.js';
import type { DatabaseClient } from '../../database/client.js';
import type { AdminService } from '../admin/admin.service.js';
import type { WorkspaceFeedRecorder } from '../feed/feed.types.js';
import { createProfileAuthMiddleware } from '../users/users.middleware.js';
import type { UsersService } from '../users/users.service.js';
import { ResumesController } from './resumes.controller.js';
import { ResumesRepository } from './resumes.repository.js';
import { ResumesService } from './resumes.service.js';

export interface CreateResumesModuleDeps {
  logger: Logger;
  dbClient: DatabaseClient;
  adminService: AdminService;
  usersService: UsersService;
  feedRecorder: WorkspaceFeedRecorder;
}

export function createResumesModule({
  logger,
  dbClient,
  adminService,
  usersService,
  feedRecorder,
}: CreateResumesModuleDeps): {
  router: Router;
} {
  const repository = new ResumesRepository(dbClient);
  const service = new ResumesService(
    repository,
    feedRecorder,
    adminService,
    logger.child({ module: 'resumes' })
  );
  const controller = new ResumesController(service);
  const authMiddleware = createProfileAuthMiddleware(usersService, {
    requireToken: false,
  });

  const router = Router();
  router.use(authMiddleware);

  router.post('/reset', asyncHandler(controller.reset));
  router.get('/', asyncHandler(controller.list));
  router.post('/', asyncHandler(controller.create));
  router.get('/:id/content', asyncHandler(controller.getContent));
  router.patch('/:id', asyncHandler(controller.update));
  router.delete('/:id', asyncHandler(controller.remove));

  return { router };
}

