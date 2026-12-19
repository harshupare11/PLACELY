import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createLogger } from '../../src/common/logger.js';

describe('logger', () => {
  it('filters log entries below configured threshold and formats JSON entries', () => {
    const stdout: string[] = [];
    const stderr: string[] = [];

    const logger = createLogger({
      level: 'info',
      json: true,
      defaultContext: { service: 'placely-backend' },
      sink: {
        log: (line) => stdout.push(line),
        error: (line) => stderr.push(line),
      },
    });

    logger.debug('ignored debug');
    logger.info('startup complete', { port: 4000 });
    logger.child({ requestId: 'req-1' }).error('boom', { error: new Error('db down') });

    assert.equal(stdout.length, 1);
    assert.equal(stderr.length, 1);

    const infoPayload = JSON.parse(stdout[0]!) as {
      level: string;
      message: string;
      context: { service: string; port: number };
    };
    assert.equal(infoPayload.level, 'info');
    assert.equal(infoPayload.message, 'startup complete');
    assert.equal(infoPayload.context.service, 'placely-backend');
    assert.equal(infoPayload.context.port, 4000);

    const errorPayload = JSON.parse(stderr[0]!) as {
      level: string;
      message: string;
      context: { requestId: string; error: { name: string; message: string } };
    };
    assert.equal(errorPayload.level, 'error');
    assert.equal(errorPayload.context.requestId, 'req-1');
    assert.equal(errorPayload.context.error.name, 'Error');
    assert.equal(errorPayload.context.error.message, 'db down');
  });

  it('suppresses all logs when level is silent', () => {
    const lines: string[] = [];
    const logger = createLogger({
      level: 'silent',
      sink: {
        log: (line) => lines.push(line),
        error: (line) => lines.push(line),
      },
    });

    logger.debug('a');
    logger.info('b');
    logger.warn('c');
    logger.error('d');

    assert.equal(lines.length, 0);
  });
});
