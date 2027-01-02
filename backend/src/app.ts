import express, { type Express } from 'express';
import type { Logger } from './common/logger.js';
import type { ModuleRouteMount } from './common/types.js';
import type { AppConfig } from './config/env.js';
import type { MongoDatabaseClient } from './database/mongodb.js';
import { createCorsMiddleware } from './middleware/cors.js';
import { createErrorHandler } from './middleware/error-handler.js';
import { notFoundHandler } from './middleware/not-found.js';
import { requestIdMiddleware } from './middleware/request-id.js';
import { createRequestLoggerMiddleware } from './middleware/request-logger.js';
import { createModuleMounts } from './modules/index.js';
import { createHealthRouter } from './routes/health.routes.js';
import { createApiRouter } from './routes/index.js';

export interface CreateAppOptions {
  config: AppConfig;
  logger: Logger;
  mongoClient: MongoDatabaseClient;
  modules?: ModuleRouteMount[];
}

/**
 * Builds the Express application without binding a network port so tests can import it cleanly.
 */
export function createApp({
  config,
  logger,
  mongoClient,
  modules = [],
}: CreateAppOptions): Express {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(requestIdMiddleware);
  app.use(createRequestLoggerMiddleware(logger));
  app.use(createCorsMiddleware(config.corsOrigins));

  // Resume uploads carry base64 file payloads, so they get a larger JSON body
  // budget than the default 100kb used everywhere else.
  const uploadPrefix = `${config.apiPrefix}/resumes`;
  app.use((req, res, next) => {
    const isUploadPath =
      req.path === uploadPrefix || req.path.startsWith(`${uploadPrefix}/`);
    const parser = isUploadPath
      ? express.json({ limit: '16mb' })
      : express.json({ limit: '100kb' });
    parser(req, res, next);
  });
  app.use(express.urlencoded({ extended: false }));

  const registeredModules = [
    ...createModuleMounts({ config, logger }),
    ...modules,
  ];

  // Root health probe and versioned API routes
  app.use('/health', createHealthRouter({ config, mongoClient }));
  app.use(
    config.apiPrefix,
    createApiRouter({ config, mongoClient, modules: registeredModules })
  );

  app.use(notFoundHandler);
  app.use(createErrorHandler(logger, config.isProduction));

  return app;
}
