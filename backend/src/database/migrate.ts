import { createLogger } from '../common/logger.js';
import { loadConfig } from '../config/env.js';
import { createDatabaseClient } from './client.js';
import { getMigrationStatus, runMigrations } from './migrator.js';

function main(): void {
  const command = process.argv[2] ?? 'up';
  const config = loadConfig();
  const logger = createLogger({
    level: config.logLevel,
    json: config.isProduction,
    defaultContext: { service: 'placely-backend', task: 'db-migrate' },
  });

  const dbClient = createDatabaseClient(config.databasePath);
  try {
    const db = dbClient.connect();

    if (command === 'status') {
      const status = getMigrationStatus(db);
      logger.info('Database migration status', {
        databasePath: config.databasePath,
        appliedCount: status.applied.length,
        pendingCount: status.pending.length,
        applied: status.applied.map((m) => m.name),
        pending: status.pending,
      });
      return;
    }

    if (command === 'up') {
      const result = runMigrations(db);
      logger.info('Database migrations completed', {
        databasePath: config.databasePath,
        appliedNow: result.appliedNow,
        totalApplied: result.totalApplied,
      });
      return;
    }

    logger.error(`Unknown migration command "${command}". Expected "up" or "status".`);
    process.exitCode = 1;
  } finally {
    dbClient.close();
  }
}

main();
