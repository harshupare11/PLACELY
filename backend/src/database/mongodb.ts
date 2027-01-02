import mongoose from 'mongoose';
import type { DatabaseHealth } from '../common/types.js';

export type MongoHealth = DatabaseHealth;

export interface MongoDatabaseClient {
  connect(uri: string): Promise<void>;
  isConnected(): boolean;
  checkHealth(): Promise<MongoHealth>;
  close(): Promise<void>;
}

/**
 * Manages the application's MongoDB connection lifecycle.
 */
export function createMongoDatabaseClient(): MongoDatabaseClient {
  return {
    async connect(uri: string): Promise<void> {
      const normalizedUri = uri.trim();
      if (!normalizedUri) {
        throw new Error(
          'MONGODB_URI is not configured. Set MONGODB_URI in the runtime environment (or backend/.env) before starting the server.'
        );
      }

      if (mongoose.connection.readyState === 1) {
        return;
      }

      await mongoose.connect(normalizedUri, {
        serverSelectionTimeoutMS: 10000,
      });
    },

    isConnected(): boolean {
      return mongoose.connection.readyState === 1;
    },

    async checkHealth(): Promise<MongoHealth> {
      const startedAt = performance.now();

      if (!this.isConnected()) {
        return {
          status: 'down',
          latencyMs: 0,
          engine: 'mongodb',
          database: null,
          error: 'MongoDB client is not connected',
        };
      }

      try {
        await mongoose.connection.db?.admin().ping();
        const latencyMs = Math.round((performance.now() - startedAt) * 100) / 100;

        return {
          status: 'up',
          latencyMs,
          engine: 'mongodb',
          database: mongoose.connection.name ?? null,
        };
      } catch (err) {
        const latencyMs = Math.round((performance.now() - startedAt) * 100) / 100;
        return {
          status: 'down',
          latencyMs,
          engine: 'mongodb',
          database: mongoose.connection.name ?? null,
          error: err instanceof Error ? err.message : 'MongoDB ping failed',
        };
      }
    },

    async close(): Promise<void> {
      if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
      }
    },
  };
}
