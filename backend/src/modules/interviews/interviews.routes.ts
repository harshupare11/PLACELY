import { Router } from 'express';
import { asyncHandler } from '../../common/async-handler.js';
import type { Logger } from '../../common/logger.js';
import type { DatabaseClient } from '../../database/client.js';
import type { AdminService } from '../admin/admin.service.js';
import { ApplicationsRepository } from '../applications/applications.repository.js';
import type { WorkspaceFeedRecorder } from '../feed/feed.types.js';
import { createProfileAuthMiddleware } from '../users/users.middleware.js';
import type { UsersService } from '../users/users.service.js';
import { InterviewsController } from './interviews.controller.js';
import { InterviewsRepository } from './interviews.repository.js';
import { InterviewsService } from './interviews.service.js';

export interface CreateInterviewsModuleDeps {
  logger: Logger;
  dbClient: DatabaseClient;
  adminService: AdminService;
  usersService: UsersService;
  feedRecorder: WorkspaceFeedRecorder;
}

export function createInterviewsModule({
  logger,
  dbClient,
  adminService,
  usersService,
  feedRecorder,
}: CreateInterviewsModuleDeps): {
  router: Router;
  repository: InterviewsRepository;
} {
  const repository = new InterviewsRepository(dbClient);
  const applicationsRepository = new ApplicationsRepository(dbClient);
  const service = new InterviewsService(
    repository,
    applicationsRepository,
    feedRecorder,
    adminService,
    logger.child({ module: 'interviews' })
  );
  const controller = new InterviewsController(service);
  const authMiddleware = createProfileAuthMiddleware(usersService, {
    requireToken: false,
  });

  const router = Router();
  router.use(authMiddleware);

  router.get('/stats', asyncHandler(controller.stats));
  router.post('/reset', asyncHandler(controller.reset));

  router.get('/', asyncHandler(controller.list));
  router.post('/', asyncHandler(controller.create));
  router.get('/:id', asyncHandler(controller.getById));
  router.patch('/:id', asyncHandler(controller.update));
  router.delete('/:id', asyncHandler(controller.remove));

  return { router, repository };
}

