import { Router } from 'express';
import type { ModuleRouteMount } from '../common/types.js';
import type { AppConfig } from '../config/env.js';
import type { MongoDatabaseClient } from '../database/mongodb.js';
import { createHealthRouter } from './health.routes.js';

export interface ApiRouterDeps {
  config: AppConfig;
  mongoClient: MongoDatabaseClient;
  modules?: ModuleRouteMount[];
}

/**
 * Central API router mounting foundation endpoints and feature modules.
 */
export function createApiRouter({ config, mongoClient, modules = [] }: ApiRouterDeps): Router {
  const router = Router();

  router.use('/health', createHealthRouter({ config, mongoClient }));

  for (const mod of modules) {
    const normalizedPrefix = mod.prefix.startsWith('/') ? mod.prefix : `/${mod.prefix}`;
    router.use(normalizedPrefix, mod.router);
  }

  return router;
}
