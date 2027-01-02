import { Router } from 'express';
import { asyncHandler } from '../common/async-handler.js';
import { sendError, sendSuccess } from '../common/http-response.js';
import type { HealthPayload } from '../common/types.js';
import type { AppConfig } from '../config/env.js';
import type { MongoDatabaseClient } from '../database/mongodb.js';

export interface HealthRouterDeps {
  config: AppConfig;
  mongoClient: MongoDatabaseClient;
}

/**
 * Creates the health and MongoDB readiness router.
 */
export function createHealthRouter({ config, mongoClient }: HealthRouterDeps): Router {
  const router = Router();

  router.get(
    '/',
    asyncHandler(async (_req, res) => {
      const dbHealth = await mongoClient.checkHealth();
      const isHealthy = dbHealth.status === 'up';

      const payload: HealthPayload = {
        status: isHealthy ? 'ok' : 'degraded',
        service: 'placely-backend',
        environment: config.nodeEnv,
        uptimeSeconds: Math.round(process.uptime() * 100) / 100,
        timestamp: new Date().toISOString(),
        database: dbHealth,
      };

      if (!isHealthy) {
        sendError(res, 503, 'SERVICE_UNAVAILABLE', 'Database readiness check failed', {
          health: payload,
        });
        return;
      }

      sendSuccess(res, payload, 200);
    })
  );

  return router;
}
