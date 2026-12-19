import { Router } from 'express';
import { sendError, sendSuccess } from '../common/http-response.js';
import type { HealthPayload } from '../common/types.js';
import type { AppConfig } from '../config/env.js';
import type { DatabaseClient } from '../database/client.js';

export interface HealthRouterDeps {
  config: AppConfig;
  dbClient: DatabaseClient;
}

/**
 * Creates the health and database readiness router.
 */
export function createHealthRouter({ config, dbClient }: HealthRouterDeps): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    const dbHealth = dbClient.checkHealth();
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
  });

  return router;
}
