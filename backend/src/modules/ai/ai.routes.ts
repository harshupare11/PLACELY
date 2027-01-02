import { Router } from 'express';
import { asyncHandler } from '../../common/async-handler.js';
import type { Logger } from '../../common/logger.js';
import { ApplicationsMongoRepository } from '../applications/applications.mongodb.repository.js';
import { InterviewsMongoRepository } from '../interviews/interviews.mongodb.repository.js';
import { createProfileAuthMiddleware } from '../users/users.middleware.js';
import type { UsersService } from '../users/users.service.js';
import { AiController } from './ai.controller.js';
import { AiService } from './ai.service.js';
import type { AiRuntimeConfig } from './ai.types.js';

export interface CreateAiModuleDeps {
  logger: Logger;
  aiRuntimeConfig: AiRuntimeConfig;
  usersService: UsersService;
}

export function createAiModule({
  logger,
  aiRuntimeConfig,
  usersService,
}: CreateAiModuleDeps): {
  router: Router;
  service: AiService;
} {
  const service = new AiService(aiRuntimeConfig, logger.child({ module: 'ai' }));
  const applicationsRepository = new ApplicationsMongoRepository();
  const interviewsRepository = new InterviewsMongoRepository();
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

