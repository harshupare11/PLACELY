import type { NextFunction, Request, Response } from 'express';
import { NotFoundError } from '../common/errors.js';

/**
 * Forwards unmatched routes to centralized error handling using the common error format.
 */
export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new NotFoundError(`Route ${req.method} ${req.originalUrl} not found`));
}
