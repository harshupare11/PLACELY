import { Router } from 'express';
import { asyncHandler } from '../../common/async-handler.js';
import type { Logger } from '../../common/logger.js';
import type { AdminService } from '../admin/admin.service.js';
import { ApplicationsMongoRepository } from '../applications/applications.mongodb.repository.js';
import type { WorkspaceFeedRecorder } from '../feed/feed.types.js';
import { createProfileAuthMiddleware } from '../users/users.middleware.js';
import type { UsersService } from '../users/users.service.js';
import { InterviewsController } from './interviews.controller.js';
import { InterviewsMongoRepository } from './interviews.mongodb.repository.js';
import { InterviewsService } from './interviews.service.js';

export interface CreateInterviewsModuleDeps {
  logger: Logger;
  adminService: AdminService;
  usersService: UsersService;
  feedRecorder: WorkspaceFeedRecorder;
}

export function createInterviewsModule({
  logger,
  adminService,
  usersService,
  feedRecorder,
}: CreateInterviewsModuleDeps): {
  router: Router;
  repository: InterviewsMongoRepository;
} {
  const repository = new InterviewsMongoRepository();
  const applicationsRepository = new ApplicationsMongoRepository();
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

