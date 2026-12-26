import { Router } from 'express';
import { asyncHandler } from '../../common/async-handler.js';
import type { Logger } from '../../common/logger.js';
import type { DatabaseClient } from '../../database/client.js';
import { createProfileAuthMiddleware } from '../users/users.middleware.js';
import type { UsersService } from '../users/users.service.js';
import { FeedController } from './feed.controller.js';
import { FeedRepository } from './feed.repository.js';
import { FeedService } from './feed.service.js';

export interface CreateFeedModuleDeps {
  logger: Logger;
  dbClient: DatabaseClient;
  usersService: UsersService;
}

export function createFeedModule({
  logger,
  dbClient,
  usersService,
}: CreateFeedModuleDeps): {
  router: Router;
  service: FeedService;
} {
  const repository = new FeedRepository(dbClient);
  const service = new FeedService(repository, logger.child({ module: 'feed' }));
  const controller = new FeedController(service);
  const authMiddleware = createProfileAuthMiddleware(usersService, {
    requireToken: false,
  });

  const router = Router();
  router.use(authMiddleware);

  router.get('/activities', asyncHandler(controller.listActivities));
  router.post('/activities/reset', asyncHandler(controller.resetFeed));
  router.get('/notifications', asyncHandler(controller.listNotifications));
  router.post('/notifications/read-all', asyncHandler(controller.markAllNotificationsRead));
  router.patch(
    '/notifications/:id/read',
    asyncHandler(controller.markNotificationRead)
  );

  return { router, service };
}

