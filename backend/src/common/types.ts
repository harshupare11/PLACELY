import type { Router } from 'express';

export interface ModuleRouteMount {
  prefix: string;
  router: Router;
}

export interface DatabaseHealth {
  status: 'up' | 'down';
  latencyMs: number;
  engine?: 'sqlite' | 'mongodb';
  database?: string | null;
  appliedMigrations?: number;
  error?: string;
}

export interface HealthPayload {
  status: 'ok' | 'degraded';
  service: string;
  environment: string;
  uptimeSeconds: number;
  timestamp: string;
  database: DatabaseHealth;
}
