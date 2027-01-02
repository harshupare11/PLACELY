import { Router } from 'express';
import { asyncHandler } from '../../common/async-handler.js';
import { ADMIN_SESSION_COOKIE_NAME } from '../../common/session-cookie.js';
import type { Logger } from '../../common/logger.js';
import type { AppConfig } from '../../config/env.js';
import { AdminController } from './admin.controller.js';
import { createRequireAdminMiddleware } from './admin.middleware.js';
import { AdminMongoRepository } from './admin.mongodb.repository.js';
import { AdminService } from './admin.service.js';

export interface CreateAdminModuleDeps {
  config: AppConfig;
  logger: Logger;
}

export function createAdminModule({ config, logger }: CreateAdminModuleDeps): {
  router: Router;
  service: AdminService;
} {
  const repository = new AdminMongoRepository();
  const service = new AdminService(repository, config.admin, logger.child({ module: 'admin' }));
  const controller = new AdminController(service, {
    name: ADMIN_SESSION_COOKIE_NAME,
    maxAgeMs: config.admin.sessionTtlMs,
    secure: config.isProduction,
  });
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
