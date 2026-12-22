import { Router } from 'express';
import { asyncHandler } from '../../common/async-handler.js';
import type { Logger } from '../../common/logger.js';
import type { AppConfig } from '../../config/env.js';
import type { DatabaseClient } from '../../database/client.js';
import { AdminController } from './admin.controller.js';
import { createRequireAdminMiddleware } from './admin.middleware.js';
import { AdminRepository } from './admin.repository.js';
import { AdminService } from './admin.service.js';

export interface CreateAdminModuleDeps {
  config: AppConfig;
  logger: Logger;
  dbClient: DatabaseClient;
}

export function createAdminModule({ config, logger, dbClient }: CreateAdminModuleDeps): {
  router: Router;
  service: AdminService;
} {
  const repository = new AdminRepository(dbClient);
  const service = new AdminService(repository, config.admin, logger.child({ module: 'admin' }));
  const controller = new AdminController(service);
  const requireAdmin = createRequireAdminMiddleware(service);

  const router = Router();

  // Public admin status & authentication routes
  router.get('/status', asyncHandler(controller.getStatus));
  router.post('/setup', asyncHandler(controller.setup));
  router.post('/login', asyncHandler(controller.login));

  // Protected admin session, governance, password, and audit log routes
  router.post('/logout', requireAdmin, asyncHandler(controller.logout));
  router.get('/session', requireAdmin, asyncHandler(controller.getSession));
  router.patch('/config', requireAdmin, asyncHandler(controller.updateConfig));
  router.post('/change-password', requireAdmin, asyncHandler(controller.changePassword));
  router.get('/audit-logs', requireAdmin, asyncHandler(controller.listAuditLogs));
  router.delete('/audit-logs', requireAdmin, asyncHandler(controller.clearAuditLogs));

  return { router, service };
}
