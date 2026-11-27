import { StandardSchemaValidationPipe } from '@nestjs/common';
import { ApiError } from './api-error.js';

type Issue = {
  readonly message: string;
  readonly path?: readonly (PropertyKey | { readonly key: PropertyKey })[];
};

function pathOf(issue: Issue): string {
  return (issue.path ?? [])
    .map((segment) => (typeof segment === 'object' ? String(segment.key) : String(segment)))
    .join('.');
}

/** Global pipe: validates every `schema` declared on @Body/@Query/@Param. */
export function createValidationPipe(): StandardSchemaValidationPipe {
  return new StandardSchemaValidationPipe({
    exceptionFactory: (issues: readonly Issue[]) =>
      new ApiError(400, 'validation_failed', {
        // Messages only — submitted values are never echoed back.
        errors: issues
          .slice(0, 50)
          .map((issue) => ({ path: pathOf(issue), message: issue.message })),
      }),
  });
}
