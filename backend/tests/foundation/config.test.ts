import assert from 'node:assert/strict';
import path from 'node:path';
import { describe, it } from 'node:test';
import { ConfigurationError } from '../../src/common/errors.js';
import { loadConfig } from '../../src/config/env.js';

describe('loadConfig', () => {
  it('loads valid defaults when optional environment variables are omitted', () => {
    const config = loadConfig({}, { loadDotEnv: false, baseDir: '/tmp/placely-test' });

    assert.equal(config.nodeEnv, 'development');
    assert.equal(config.isProduction, false);
    assert.equal(config.isTest, false);
    assert.equal(config.host, '0.0.0.0');
    assert.equal(config.port, 4000);
    assert.equal(config.apiPrefix, '/api/v1');
    assert.equal(config.logLevel, 'info');
    assert.equal(config.databasePath, path.resolve('/tmp/placely-test', './data/placely.db'));
    assert.deepEqual(config.corsOrigins, ['http://localhost:3000']);
    assert.equal(config.shutdownTimeoutMs, 10000);
  });

  it('normalizes valid environment overrides', () => {
    const config = loadConfig(
      {
        NODE_ENV: 'production',
        HOST: '127.0.0.1',
        PORT: '8080',
        API_PREFIX: '/api/v2/',
        LOG_LEVEL: 'warn',
        DATABASE_PATH: ':memory:',
        CORS_ORIGIN: 'https://app.example.com/, https://admin.example.com',
        SHUTDOWN_TIMEOUT_MS: '5000',
      },
      { loadDotEnv: false }
    );

    assert.equal(config.nodeEnv, 'production');
    assert.equal(config.isProduction, true);
    assert.equal(config.host, '127.0.0.1');
    assert.equal(config.port, 8080);
    assert.equal(config.apiPrefix, '/api/v2');
    assert.equal(config.logLevel, 'warn');
    assert.equal(config.databasePath, ':memory:');
    assert.deepEqual(config.corsOrigins, [
      'https://app.example.com',
      'https://admin.example.com',
    ]);
    assert.equal(config.shutdownTimeoutMs, 5000);
  });

  it('defaults LOG_LEVEL to silent in test environment when unset', () => {
    const config = loadConfig({ NODE_ENV: 'test' }, { loadDotEnv: false });
    assert.equal(config.isTest, true);
    assert.equal(config.logLevel, 'silent');
  });

  it('throws ConfigurationError with actionable details on invalid settings', () => {
    assert.throws(
      () =>
        loadConfig(
          {
            NODE_ENV: 'staging',
            PORT: '70000',
            API_PREFIX: 'api/v1',
            LOG_LEVEL: 'verbose',
            DATABASE_PATH: '   ',
            MONGODB_URI: 'http://not-mongo',
            SHUTDOWN_TIMEOUT_MS: '-1',
          },
          { loadDotEnv: false }
        ),
      (err: unknown) => {
        assert.ok(err instanceof ConfigurationError);
        assert.match(err.message, /NODE_ENV/);
        assert.match(err.message, /PORT/);
        assert.match(err.message, /API_PREFIX/);
        assert.match(err.message, /LOG_LEVEL/);
        assert.match(err.message, /DATABASE_PATH/);
        assert.match(err.message, /MONGODB_URI/);
        assert.match(err.message, /SHUTDOWN_TIMEOUT_MS/);
        return true;
      }
    );
  });
});
