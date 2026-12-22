export type ErrorCode =
  | 'BAD_REQUEST'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'TOO_MANY_REQUESTS'
  | 'CONFIGURATION_ERROR'
  | 'DATABASE_ERROR'
  | 'SERVICE_UNAVAILABLE'
  | 'INTERNAL_ERROR';

export interface AppErrorOptions {
  statusCode: number;
  code: ErrorCode;
  message: string;
  details?: unknown;
  isOperational?: boolean;
  cause?: unknown;
}

/**
 * Base operational error for predictable HTTP error responses and centralized logging.
 */
export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: ErrorCode;
  public readonly details?: unknown;
  public readonly isOperational: boolean;

  constructor(options: AppErrorOptions) {
    super(options.message, options.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = new.target.name;
    this.statusCode = options.statusCode;
    this.code = options.code;
    this.details = options.details;
    this.isOperational = options.isOperational ?? true;
    Error.captureStackTrace?.(this, new.target);
  }
}

export class BadRequestError extends AppError {
  constructor(message: string, details?: unknown) {
    super({
      statusCode: 400,
      code: 'BAD_REQUEST',
      message,
      details,
    });
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required', details?: unknown) {
    super({
      statusCode: 401,
      code: 'UNAUTHORIZED',
      message,
      details,
    });
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Access forbidden', details?: unknown) {
    super({
      statusCode: 403,
      code: 'FORBIDDEN',
      message,
      details,
    });
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found', details?: unknown) {
    super({
      statusCode: 404,
      code: 'NOT_FOUND',
      message,
      details,
    });
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Resource conflict', details?: unknown) {
    super({
      statusCode: 409,
      code: 'CONFLICT',
      message,
      details,
    });
  }
}

export class TooManyRequestsError extends AppError {
  constructor(message = 'Too many requests', details?: unknown) {
    super({
      statusCode: 429,
      code: 'TOO_MANY_REQUESTS',
      message,
      details,
    });
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(message = 'Service temporarily unavailable', details?: unknown) {
    super({
      statusCode: 503,
      code: 'SERVICE_UNAVAILABLE',
      message,
      details,
    });
  }
}

export class DatabaseError extends AppError {
  constructor(message = 'Database operation failed', cause?: unknown, details?: unknown) {
    super({
      statusCode: 503,
      code: 'DATABASE_ERROR',
      message,
      details,
      cause,
    });
  }
}

export class ConfigurationError extends AppError {
  constructor(message: string, details?: unknown) {
    super({
      statusCode: 500,
      code: 'CONFIGURATION_ERROR',
      message,
      details,
      isOperational: false,
    });
  }
}
