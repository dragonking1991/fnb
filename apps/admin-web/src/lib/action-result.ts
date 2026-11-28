import 'server-only';
import type { ErrorCode, ModuleKey } from '@fnb/contracts';
import { ApiProblem } from './api';

export type ActionFailure = {
  readonly ok: false;
  readonly code: ErrorCode;
  readonly modules?: readonly ModuleKey[];
  readonly fields?: readonly { path: string; message: string }[];
};

export type ActionResult<T = undefined> =
  | (T extends undefined ? { readonly ok: true } : { readonly ok: true; readonly data: T })
  | ActionFailure;

/** Maps an API problem to a serialisable result; anything else is an internal error. */
export function failure(err: unknown): ActionFailure {
  if (err instanceof ApiProblem) {
    const modules = err.problem.meta?.modules as ModuleKey[] | undefined;
    return {
      ok: false,
      code: err.code,
      ...(modules ? { modules } : {}),
      ...(err.problem.errors ? { fields: err.problem.errors } : {}),
    };
  }
  return { ok: false, code: 'internal_error' };
}

interface SchemaError {
  readonly issues: readonly { readonly path: readonly PropertyKey[]; readonly message: string }[];
}

/** Input rejected before reaching the API (the API validates again). */
export function invalid(error?: SchemaError): ActionFailure {
  return {
    ok: false,
    code: 'validation_failed',
    ...(error
      ? {
          fields: error.issues
            .slice(0, 20)
            .map((issue) => ({ path: issue.path.map(String).join('.'), message: issue.message })),
        }
      : {}),
  };
}
