import mongoose from 'mongoose';

export interface MongoHealth {
  status: 'up' | 'down';
  database: string | null;
}

export interface MongoDatabaseClient {
  connect(uri: string): Promise<void>;
  isConnected(): boolean;
  checkHealth(): Promise<MongoHealth>;
  close(): Promise<void>;
}

/**
 * Manages the MongoDB connection independently of SQLite.
 */
export function createMongoDatabaseClient(): MongoDatabaseClient {
  return {
    async connect(uri: string): Promise<void> {
      if (!uri.trim()) {
        throw new Error('MONGODB_URI is not configured');
      }

      if (mongoose.connection.readyState === 1) {
        return;
      }

      await mongoose.connect(uri, {
        serverSelectionTimeoutMS: 10000,
      });
    },

    isConnected(): boolean {
      return mongoose.connection.readyState === 1;
    },

    async checkHealth(): Promise<MongoHealth> {
      if (!this.isConnected()) {
        return {
          status: 'down',
          database: null,
        };
      }

      try {
        await mongoose.connection.db?.admin().ping();

        return {
          status: 'up',
          database: mongoose.connection.name ?? null,
        };
      } catch {
        return {
          status: 'down',
          database: mongoose.connection.name ?? null,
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