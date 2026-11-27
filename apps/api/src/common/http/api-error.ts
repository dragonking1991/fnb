import { HttpException } from '@nestjs/common';
import type { ErrorCode } from '@fnb/contracts';

export interface ApiErrorOptions {
  readonly detail?: string;
  readonly errors?: readonly { readonly path: string; readonly message: string }[];
  readonly meta?: Record<string, unknown>;
}

const TITLES: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  413: 'Payload Too Large',
  415: 'Unsupported Media Type',
  422: 'Unprocessable Content',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
  503: 'Service Unavailable',
};

export function titleFor(status: number): string {
  return TITLES[status] ?? 'Error';
}

/** Domain error rendered as RFC 9457 problem details with a stable `code`. */
export class ApiError extends HttpException {
  constructor(
    status: number,
    readonly code: ErrorCode,
    readonly extras: ApiErrorOptions = {},
  ) {
    super({ code, ...extras }, status);
  }

  static unauthenticated(code: ErrorCode = 'unauthenticated'): ApiError {
    return new ApiError(401, code);
  }

  static forbidden(code: ErrorCode = 'forbidden'): ApiError {
    return new ApiError(403, code);
  }

  static notFound(): ApiError {
    return new ApiError(404, 'not_found');
  }

  static conflict(code: ErrorCode = 'conflict', detail?: string): ApiError {
    return new ApiError(409, code, detail ? { detail } : {});
  }

  static validation(
    errors: ApiErrorOptions['errors'],
    code: ErrorCode = 'validation_failed',
  ): ApiError {
    return new ApiError(422, code, { errors });
  }
}
