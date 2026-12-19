import { Router } from 'express';
import type { ModuleRouteMount } from '../common/types.js';
import type { AppConfig } from '../config/env.js';
import type { DatabaseClient } from '../database/client.js';
import { createHealthRouter } from './health.routes.js';

export interface ApiRouterDeps {
  config: AppConfig;
  dbClient: DatabaseClient;
  modules?: ModuleRouteMount[];
}

/**
 * Central API router mounting foundation endpoints and future feature modules.
 */
export function createApiRouter({ config, dbClient, modules = [] }: ApiRouterDeps): Router {
  const router = Router();

  router.use('/health', createHealthRouter({ config, dbClient }));

  for (const mod of modules) {
    const normalizedPrefix = mod.prefix.startsWith('/') ? mod.prefix : `/${mod.prefix}`;
    router.use(normalizedPrefix, mod.router);
  }

  return router;
}
