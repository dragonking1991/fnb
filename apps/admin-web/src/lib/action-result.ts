import 'server-only';
import type { ErrorCode, ModuleKey } from '@fnb/contracts';
import { ApiProblem } from './api';

/** Problem details the UI turns into specific messages ("T1, T2 already exist"). */
export type FailureDetail = {
  readonly names?: readonly string[];
  readonly tables?: number;
  readonly limit?: number;
};

export type ActionFailure = {
  readonly ok: false;
  readonly code: ErrorCode;
  readonly modules?: readonly ModuleKey[];
  readonly fields?: readonly { path: string; message: string }[];
  readonly detail?: FailureDetail;
};

export type ActionResult<T = undefined> =
  | (T extends undefined ? { readonly ok: true } : { readonly ok: true; readonly data: T })
  | ActionFailure;

const isCount = (value: unknown): value is number => Number.isSafeInteger(value);

/** Only known, well-typed details cross to the browser. */
function detailOf(meta: Readonly<Record<string, unknown>> | undefined): FailureDetail | undefined {
  if (!meta) return undefined;
  const names = Array.isArray(meta.names)
    ? meta.names.filter((n): n is string => typeof n === 'string').slice(0, 20)
    : undefined;
  const detail: FailureDetail = {
    ...(names?.length ? { names } : {}),
    ...(isCount(meta.tables) ? { tables: meta.tables } : {}),
    ...(isCount(meta.limit) ? { limit: meta.limit } : {}),
  };
  return Object.keys(detail).length > 0 ? detail : undefined;
}

/** Maps an API problem to a serialisable result; anything else is an internal error. */
export function failure(err: unknown): ActionFailure {
  if (err instanceof ApiProblem) {
    const modules = err.problem.meta?.modules as ModuleKey[] | undefined;
    const detail = detailOf(err.problem.meta);
    return {
      ok: false,
      code: err.code,
      ...(modules ? { modules } : {}),
      ...(err.problem.errors ? { fields: err.problem.errors } : {}),
      ...(detail ? { detail } : {}),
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
