import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import type { ErrorCode, ProblemDetails } from '@fnb/contracts';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { ApiError, titleFor } from './api-error.js';

interface Mapped {
  status: number;
  code: ErrorCode;
  detail?: string;
  errors?: ProblemDetails['errors'];
  meta?: Record<string, unknown>;
}

const PG_CODES: Record<string, Mapped> = {
  '23505': { status: 409, code: 'conflict' }, // unique_violation
  '23P01': { status: 409, code: 'conflict' }, // overlapping freeze/scheduling windows
  '23503': { status: 422, code: 'validation_failed', detail: 'Referenced record does not exist' },
  '23514': { status: 422, code: 'validation_failed' }, // check_violation
  '23502': { status: 422, code: 'validation_failed' }, // not_null_violation
  '22P02': { status: 400, code: 'validation_failed' }, // invalid_text_representation
  '42501': { status: 403, code: 'forbidden' }, // insufficient_privilege incl. RLS WITH CHECK
  '40001': { status: 409, code: 'conflict' }, // serialization_failure
  '40P01': { status: 409, code: 'conflict' }, // deadlock_detected
  '57014': { status: 503, code: 'internal_error' }, // statement timeout
  '55P03': { status: 503, code: 'internal_error' }, // lock_not_available (lock_timeout)
  FN409: { status: 409, code: 'conflict' }, // business rule (append-only, closed shift…)
  FN422: { status: 422, code: 'validation_failed' },
};

const FASTIFY_CODES: Record<string, Mapped> = {
  FST_ERR_CTP_BODY_TOO_LARGE: { status: 413, code: 'payload_too_large' },
  FST_ERR_CTP_INVALID_MEDIA_TYPE: { status: 415, code: 'validation_failed' },
  FST_ERR_CTP_INVALID_CONTENT_LENGTH: { status: 400, code: 'validation_failed' },
  FST_ERR_CTP_EMPTY_JSON_BODY: { status: 400, code: 'validation_failed' },
  FST_ERR_CTP_INVALID_JSON_BODY: { status: 400, code: 'validation_failed' },
};

function hasStringCode(e: unknown): e is { code: string } {
  return typeof e === 'object' && e !== null && typeof (e as { code?: unknown }).code === 'string';
}

export function mapException(exception: unknown): Mapped {
  if (exception instanceof ApiError) {
    return { status: exception.getStatus(), code: exception.code, ...exception.extras };
  }
  if (exception instanceof ThrottlerException) return { status: 429, code: 'rate_limited' };
  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    const code: ErrorCode =
      status === 401
        ? 'unauthenticated'
        : status === 403
          ? 'forbidden'
          : status === 404
            ? 'not_found'
            : status === 413
              ? 'payload_too_large'
              : status === 429
                ? 'rate_limited'
                : status >= 500
                  ? 'internal_error'
                  : 'validation_failed';
    return { status, code };
  }
  if (hasStringCode(exception)) {
    const mapped = PG_CODES[exception.code] ?? FASTIFY_CODES[exception.code];
    if (mapped) return mapped;
    if (exception.code.startsWith('FST_ERR_CTP')) return { status: 400, code: 'validation_failed' };
  }
  return { status: 500, code: 'internal_error' };
}

/**
 * Renders every error as RFC 9457 `application/problem+json`. Server errors
 * never leak messages, stack traces or SQL; they are logged with the request id.
 */
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Http');

  catch(exception: unknown, host: ArgumentsHost): void {
    if (host.getType() !== 'http') throw exception;
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<FastifyRequest>();
    const reply = ctx.getResponse<FastifyReply>();
    const mapped = mapException(exception);

    if (mapped.status >= 500) {
      this.logger.error(
        { requestId: request.id, route: request.routeOptions?.url, err: describe(exception) },
        'Unhandled error',
      );
    }

    const body: ProblemDetails = {
      type: `https://docs.fnb.local/problems/${mapped.code}`,
      title: titleFor(mapped.status),
      status: mapped.status,
      code: mapped.code,
      requestId: request.id,
      ...(mapped.detail && mapped.status < 500 ? { detail: mapped.detail } : {}),
      ...(mapped.errors ? { errors: mapped.errors } : {}),
      ...(mapped.meta ? { meta: mapped.meta } : {}),
    };
    if (
      mapped.status === 429 &&
      exception instanceof ApiError &&
      typeof mapped.meta?.retryAfter === 'number'
    ) {
      void reply.header('retry-after', String(mapped.meta.retryAfter));
    }
    void reply.status(mapped.status).header('content-type', 'application/problem+json').send(body);
  }
}

function describe(exception: unknown): Record<string, unknown> {
  if (exception instanceof Error) {
    return { name: exception.name, message: exception.message, stack: exception.stack };
  }
  return { value: String(exception) };
}
