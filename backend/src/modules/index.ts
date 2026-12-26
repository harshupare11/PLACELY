import type { Logger } from '../common/logger.js';
import type { ModuleRouteMount } from '../common/types.js';
import type { AppConfig } from '../config/env.js';
import type { DatabaseClient } from '../database/client.js';
import { createAdminModule } from './admin/admin.routes.js';
import { createAiModule } from './ai/ai.routes.js';
import { createApplicationsModule } from './applications/applications.routes.js';
import { createFeedModule } from './feed/feed.routes.js';
import { createInterviewsModule } from './interviews/interviews.routes.js';
import { createResumesModule } from './resumes/resumes.routes.js';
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
  const feedModule = createFeedModule({
    logger: deps.logger,
    dbClient: deps.dbClient,
    usersService: usersModule.service,
  });
  const applicationsModule = createApplicationsModule({
    logger: deps.logger,
    dbClient: deps.dbClient,
    adminService: adminModule.service,
    usersService: usersModule.service,
    feedRecorder: feedModule.service,
  });
  const interviewsModule = createInterviewsModule({
    logger: deps.logger,
    dbClient: deps.dbClient,
    adminService: adminModule.service,
    usersService: usersModule.service,
    feedRecorder: feedModule.service,
  });
  const resumesModule = createResumesModule({
    logger: deps.logger,
    dbClient: deps.dbClient,
    adminService: adminModule.service,
    usersService: usersModule.service,
    feedRecorder: feedModule.service,
  });
  const aiModule = createAiModule({
    logger: deps.logger,
    dbClient: deps.dbClient,
    aiRuntimeConfig: deps.config.ai,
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
    {
      prefix: '/interviews',
      router: interviewsModule.router,
    },
    {
      prefix: '/resumes',
      router: resumesModule.router,
    },
    {
      prefix: '/feed',
      router: feedModule.router,
    },
    {
      prefix: '/ai',
      router: aiModule.router,
    },
  ];
}

