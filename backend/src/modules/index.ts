import type { Logger } from '../common/logger.js';
import type { ModuleRouteMount } from '../common/types.js';
import type { AppConfig } from '../config/env.js';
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
}

/**
 * Instantiates and returns all enabled business module route mounts.
 */
export function createModuleMounts(deps: RegisterModulesDeps): ModuleRouteMount[] {
  const adminModule = createAdminModule({
    config: deps.config,
    logger: deps.logger,
  });
  const usersModule = createUsersModule({
    config: deps.config,
    logger: deps.logger,
    adminService: adminModule.service,
  });
  const feedModule = createFeedModule({
    logger: deps.logger,
    usersService: usersModule.service,
  });
  const applicationsModule = createApplicationsModule({
    logger: deps.logger,
    adminService: adminModule.service,
    usersService: usersModule.service,
    feedRecorder: feedModule.service,
  });
  const interviewsModule = createInterviewsModule({
    logger: deps.logger,
    adminService: adminModule.service,
    usersService: usersModule.service,
    feedRecorder: feedModule.service,
  });
  const resumesModule = createResumesModule({
    logger: deps.logger,
    adminService: adminModule.service,
    usersService: usersModule.service,
    feedRecorder: feedModule.service,
  });
  const aiModule = createAiModule({
    logger: deps.logger,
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
