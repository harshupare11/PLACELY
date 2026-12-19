import type { Response } from 'express';
import type { ErrorCode } from './errors.js';

export interface ResponseMeta {
  requestId?: string;
  [key: string]: unknown;
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta?: ResponseMeta;
}

export interface ApiErrorBody {
  code: ErrorCode;
  message: string;
  requestId?: string;
  details?: unknown;
}

export interface ApiErrorResponse {
  success: false;
  error: ApiErrorBody;
}

function getRequestId(res: Response): string | undefined {
  const value = res.locals?.requestId;
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

export function sendSuccess<T>(
  res: Response,
  data: T,
  statusCode = 200,
  meta?: ResponseMeta
): Response<ApiSuccessResponse<T>> {
  const requestId = getRequestId(res);
  const mergedMeta: ResponseMeta | undefined =
    requestId || meta
      ? {
          ...(requestId ? { requestId } : {}),
          ...(meta ?? {}),
        }
      : undefined;

  const payload: ApiSuccessResponse<T> = mergedMeta
    ? { success: true, data, meta: mergedMeta }
    : { success: true, data };

  return res.status(statusCode).json(payload);
}

export function sendError(
  res: Response,
  statusCode: number,
  code: ErrorCode,
  message: string,
  details?: unknown
): Response<ApiErrorResponse> {
  const requestId = getRequestId(res);
  const errorBody: ApiErrorBody = {
    code,
    message,
    ...(requestId ? { requestId } : {}),
    ...(details !== undefined ? { details } : {}),
  };

  return res.status(statusCode).json({
    success: false,
    error: errorBody,
  });
}
