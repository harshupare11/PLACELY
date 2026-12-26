import { Router } from 'express';
import { asyncHandler } from '../../common/async-handler.js';
import type { Logger } from '../../common/logger.js';
import type { DatabaseClient } from '../../database/client.js';
import type { AdminService } from '../admin/admin.service.js';
import type { WorkspaceFeedRecorder } from '../feed/feed.types.js';
import { createProfileAuthMiddleware } from '../users/users.middleware.js';
import type { UsersService } from '../users/users.service.js';
import { ApplicationsController } from './applications.controller.js';
import { ApplicationsRepository } from './applications.repository.js';
import { ApplicationsService } from './applications.service.js';

export interface CreateApplicationsModuleDeps {
  logger: Logger;
  dbClient: DatabaseClient;
  adminService: AdminService;
  usersService: UsersService;
  feedRecorder?: WorkspaceFeedRecorder;
}

export function createApplicationsModule({
  logger,
  dbClient,
  adminService,
  usersService,
  feedRecorder,
}: CreateApplicationsModuleDeps): {
  router: Router;
  service: ApplicationsService;
} {
  const repository = new ApplicationsRepository(dbClient);
  const service = new ApplicationsService(
    repository,
    adminService,
    logger.child({ module: 'applications' }),
    feedRecorder
  );
  const controller = new ApplicationsController(service);
  const authMiddleware = createProfileAuthMiddleware(usersService, {
    requireToken: false,
  });

  const router = Router();
  router.use(authMiddleware);

  // Static routes before /:id
  router.get('/stats', asyncHandler(controller.stats));
  router.post('/reset', asyncHandler(controller.reset));

  // Core CRUD + status
  router.get('/', asyncHandler(controller.list));
  router.post('/', asyncHandler(controller.create));
  router.get('/:id', asyncHandler(controller.getById));
  router.patch('/:id', asyncHandler(controller.update));
  router.patch('/:id/status', asyncHandler(controller.updateStatus));
  router.delete('/:id', asyncHandler(controller.remove));

  // Notes & Checklist sub-resources
  router.post('/:id/notes', asyncHandler(controller.addNote));
  router.delete('/:id/notes/:noteId', asyncHandler(controller.deleteNote));
  router.post('/:id/checklist', asyncHandler(controller.addChecklistItem));
  router.patch('/:id/checklist/:itemId', asyncHandler(controller.updateChecklistItem));
  router.delete('/:id/checklist/:itemId', asyncHandler(controller.deleteChecklistItem));

  return { router, service };
}
