export type ErrorCode =
  | 'BAD_REQUEST'
  | 'NOT_FOUND'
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
