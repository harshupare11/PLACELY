import type { Logger } from '../common/logger.js';
import type { ModuleRouteMount } from '../common/types.js';
import type { AppConfig } from '../config/env.js';
import type { DatabaseClient } from '../database/client.js';
import { createAdminModule } from './admin/admin.routes.js';
import { createApplicationsModule } from './applications/applications.routes.js';
import { createUsersModule } from './users/users.routes.js';

export interface RegisterModulesDeps {
  config: AppConfig;
  logger: Logger;
  dbClient: DatabaseClient;
}

/**
 * Instantiates and returns all enabled business module route mounts.
 */
export function createModuleMounts(deps: RegisterModulesDeps): ModuleRouteMount[] {
  const adminModule = createAdminModule(deps);
  const usersModule = createUsersModule({
    ...deps,
    adminService: adminModule.service,
  });
  const applicationsModule = createApplicationsModule({
    logger: deps.logger,
    dbClient: deps.dbClient,
    adminService: adminModule.service,
    usersService: usersModule.service,
  });

  return [
    {
      prefix: '/admin',
      router: adminModule.router,
    },
    {
      prefix: '/users',
      router: usersModule.usersRouter,
    },
    {
      prefix: '/profile',
      router: usersModule.profileRouter,
    },
    {
      prefix: '/applications',
      router: applicationsModule.router,
    },
  ];
}
