import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

/**
 * Attaches a correlation ID to each request/response for tracing and error payloads.
 */
export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.header('x-request-id')?.trim();
  const requestId =
    incoming && incoming.length > 0 && incoming.length <= 128 ? incoming : crypto.randomUUID();

  res.locals.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
}
