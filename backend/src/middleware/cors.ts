import type { NextFunction, Request, RequestHandler, Response } from 'express';

/**
 * Minimal CORS middleware driven by configured allowed origins.
 */
export function createCorsMiddleware(allowedOrigins: string[]): RequestHandler {
  const allowAll = allowedOrigins.includes('*');
  const originSet = new Set(allowedOrigins);

  return (req: Request, res: Response, next: NextFunction): void => {
    const requestOrigin = req.header('origin');

    if (allowAll) {
      res.setHeader('Access-Control-Allow-Origin', '*');
    } else if (requestOrigin && originSet.has(requestOrigin)) {
      res.setHeader('Access-Control-Allow-Origin', requestOrigin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Vary', 'Origin');
    }

    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type,Authorization,X-Request-Id,X-Placely-CSAF'
    );

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }

    next();
  };
}
