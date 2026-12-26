import { Router } from 'express';
import { asyncHandler } from '../../common/async-handler.js';
import type { Logger } from '../../common/logger.js';
import type { DatabaseClient } from '../../database/client.js';
import { ApplicationsRepository } from '../applications/applications.repository.js';
import { InterviewsRepository } from '../interviews/interviews.repository.js';
import { createProfileAuthMiddleware } from '../users/users.middleware.js';
import type { UsersService } from '../users/users.service.js';
import { AiController } from './ai.controller.js';
import { AiService } from './ai.service.js';
import type { AiRuntimeConfig } from './ai.types.js';

export interface CreateAiModuleDeps {
  logger: Logger;
  dbClient: DatabaseClient;
  aiRuntimeConfig: AiRuntimeConfig;
  usersService: UsersService;
}

export function createAiModule({
  logger,
  dbClient,
  aiRuntimeConfig,
  usersService,
}: CreateAiModuleDeps): {
  router: Router;
  service: AiService;
} {
  const service = new AiService(aiRuntimeConfig, logger.child({ module: 'ai' }));
  const applicationsRepository = new ApplicationsRepository(dbClient);
  const interviewsRepository = new InterviewsRepository(dbClient);
  const controller = new AiController(service, applicationsRepository, interviewsRepository);
  const authMiddleware = createProfileAuthMiddleware(usersService, {
    requireToken: false,
  });

  const router = Router();
  router.use(authMiddleware);

  router.get('/status', asyncHandler(controller.status));
  router.post('/interview-prep', asyncHandler(controller.interviewPrep));

  return { router, service };
}

