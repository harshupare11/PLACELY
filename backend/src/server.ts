
import type http from 'node:http';
import { createApp } from './app.js';
import { createLogger } from './common/logger.js';
import { loadConfig } from './config/env.js';
import { createDatabaseClient } from './database/client.js';
import { createMongoDatabaseClient } from './database/mongodb.js';
import { runMigrations } from './database/migrator.js';

async function startServer(): Promise<void> {
  const config = loadConfig();

  const logger = createLogger({
    level: config.logLevel,
    json: config.isProduction,
    defaultContext: { service: 'placely-backend' },
  });

  // Initialize SQLite (existing database).
  const dbClient = createDatabaseClient(config.databasePath);
  const db = dbClient.connect();

  const migrationResult = runMigrations(db);

  logger.info('SQLite database initialized', {
    databasePath: config.databasePath,
    appliedNow: migrationResult.appliedNow.length,
    totalApplied: migrationResult.totalApplied,
  });

  // Initialize MongoDB independently.
  const mongoClient = createMongoDatabaseClient();

  try {
    await mongoClient.connect(config.mongodbUri);

    logger.info('MongoDB connected successfully', {
      database: 'connected',
    });
  } catch (err) {
    dbClient.close();
    throw err;
  }

  const app = createApp({ config, logger, dbClient });

  let server: http.Server | null = null;
  let isShuttingDown = false;

  const closeDatabases = async (): Promise<void> => {
    try {
      await mongoClient.close();
    } catch (err) {
      logger.error('Error closing MongoDB connection', { error: err });
    }

    try {
      dbClient.close();
    } catch (err) {
      logger.error('Error closing SQLite connection', { error: err });
    }
  };

  const shutdown = (signal: string, exitCode = 0): void => {
    if (isShuttingDown) {
      return;
    }

    isShuttingDown = true;
    logger.info('Shutdown initiated', { signal });

    const forceTimer = setTimeout(() => {
      logger.error('Graceful shutdown timed out', {
        timeoutMs: config.shutdownTimeoutMs,
      });

      void closeDatabases().finally(() => process.exit(1));
    }, config.shutdownTimeoutMs);

    forceTimer.unref();

    const finish = async (): Promise<void> => {
      clearTimeout(forceTimer);
      await closeDatabases();
      logger.info('Shutdown completed');
      process.exit(exitCode);
    };

    if (server) {
      server.close((err) => {
        if (err) {
          logger.error('Error while closing HTTP server', { error: err });
          void finish();
          return;
        }

        void finish();
      });
    } else {
      void finish();
    }
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled promise rejection', { error: reason });
  });

  process.on('uncaughtException', (err) => {
    logger.error('Uncaught exception', { error: err });
    shutdown('uncaughtException', 1);
  });

  server = app.listen(config.port, config.host, () => {
    logger.info('Backend server listening', {
      host: config.host,
      port: config.port,
      environment: config.nodeEnv,
      apiPrefix: config.apiPrefix,
    });
  });

  server.on('error', (err) => {
    logger.error('HTTP server failed', { error: err });
    void closeDatabases().finally(() => process.exit(1));
  });
}

void startServer().catch((err) => {
  console.error('Backend startup failed:', err);
  process.exit(1);
});
