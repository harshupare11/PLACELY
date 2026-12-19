import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { Logger } from '../common/logger.js';

/**
 * Logs completed HTTP requests with status code, duration, and correlation ID.
 */
export function createRequestLoggerMiddleware(logger: Logger): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    const start = performance.now();

    res.on('finish', () => {
      const durationMs = Math.round((performance.now() - start) * 100) / 100;
      const context = {
        requestId: typeof res.locals.requestId === 'string' ? res.locals.requestId : undefined,
        method: req.method,
        path: req.originalUrl,
        statusCode: res.statusCode,
        durationMs,
      };

      if (res.statusCode >= 500) {
        logger.error('HTTP request failed', context);
      } else if (res.statusCode >= 400) {
        logger.warn('HTTP request rejected', context);
      } else {
        logger.info('HTTP request completed', context);
      }
    });

    next();
  };
}
