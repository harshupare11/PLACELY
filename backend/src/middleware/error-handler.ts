import type { ErrorRequestHandler } from 'express';
import { AppError } from '../common/errors.js';
import { sendError } from '../common/http-response.js';
import type { Logger } from '../common/logger.js';

interface BodyParserSyntaxError extends SyntaxError {
  status?: number;
  type?: string;
}

function isMalformedJsonError(err: unknown): err is BodyParserSyntaxError {
  if (!(err instanceof SyntaxError)) {
    return false;
  }
  const candidate = err as BodyParserSyntaxError;
  return candidate.status === 400 || candidate.type === 'entity.parse.failed';
}

/**
 * Centralized Express error middleware producing consistent JSON error envelopes.
 */
export function createErrorHandler(logger: Logger, isProduction: boolean): ErrorRequestHandler {
  return (err, req, res, _next) => {
    const requestId = typeof res.locals.requestId === 'string' ? res.locals.requestId : undefined;

    if (isMalformedJsonError(err)) {
      logger.warn('Malformed JSON request body', {
        requestId,
        method: req.method,
        path: req.originalUrl,
      });
      sendError(res, 400, 'BAD_REQUEST', 'Malformed JSON request body');
      return;
    }

    if (err instanceof AppError) {
      const logMeta = {
        requestId,
        code: err.code,
        statusCode: err.statusCode,
        method: req.method,
        path: req.originalUrl,
        ...(err.cause ? { cause: err.cause } : {}),
      };

      if (err.statusCode >= 500) {
        logger.error(err.message, { ...logMeta, error: err });
      } else {
        logger.warn(err.message, logMeta);
      }

      const exposeDetails = !isProduction || err.statusCode < 500;
      sendError(
        res,
        err.statusCode,
        err.code,
        isProduction && err.statusCode >= 500 && !err.isOperational
          ? 'Internal server error'
          : err.message,
        exposeDetails ? err.details : undefined
      );
      return;
    }

    logger.error('Unhandled application error', {
      requestId,
      method: req.method,
      path: req.originalUrl,
      error: err,
    });

    const message =
      !isProduction && err instanceof Error && err.message
        ? err.message
        : 'An unexpected internal error occurred';

    sendError(res, 500, 'INTERNAL_ERROR', message);
  };
}
