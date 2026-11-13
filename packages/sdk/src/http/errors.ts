/**
 * The one error type of the HTTP client (spec p1/11 → Errors). Every failure the client reports
 * is an `ApiError`: an HTTP answer outside 2xx (`http`), the request timeout (`timeout`), a
 * failed fetch (`network`), or a destination the client refused before any fetch (`refused`, a
 * defect in the caller). `moduleRoute` (kn-dev spec p4/14 C15) adds three: no session to send
 * with (`session-ended`: signed out, or the refresh before sending failed; nothing was sent), an
 * answer body over the caller's limit (`too-large`) and a stream answer (`unsupported`), each
 * aborted. A caller's own abort is not an `ApiError`: its `AbortError` passes through unchanged.
 */

import type { ErrorDocumentError } from '../protocol.ts';

export type ApiErrorKind = 'http' | 'timeout' | 'network' | 'refused' | 'session-ended' | 'too-large' | 'unsupported';

/**
 * One JSON:API error object (spec p1/08 → Error envelope contract; spec p2/40 rule 7). `source`
 * holds one of `pointer` (a body member), `parameter` (a query parameter; the field it names is
 * `meta.field`) or `header` (`Accept` on a `406`, `Content-Type` on a `415`).
 */
/** JSON:API members are optional for client-generated errors and partial upstream objects. */
export type ApiErrorObject = Partial<Omit<ErrorDocumentError, 'meta'>> & {
  meta?: Partial<ErrorDocumentError['meta']>;
};

export interface ApiErrorInit {
  kind: ApiErrorKind;
  status?: number | null;
  errors?: readonly ApiErrorObject[];
  requestId?: string | null;
  retryAfterMs?: number | null;
  message?: string;
}

export class ApiError extends Error {
  override readonly name = 'ApiError';
  readonly kind: ApiErrorKind;
  readonly status: number | null;
  /** `errors[0].code`. */
  readonly code: string | null;
  /** `errors[0].detail`, else its `title`. */
  readonly detail: string | null;
  readonly errors: readonly ApiErrorObject[];
  /** The response's `X-Request-Id`, else `errors[0].meta.requestId`. */
  readonly requestId: string | null;
  /** The `Retry-After` the server sent, in ms (uncapped). */
  readonly retryAfterMs: number | null;

  constructor(init: ApiErrorInit) {
    const errors = init.errors ?? [];
    const first = errors[0];
    const code = first?.code ?? null;
    const detail = first?.detail ?? first?.title ?? null;
    const status = init.status ?? null;
    super(init.message ?? describe(init.kind, status, code, detail));
    this.kind = init.kind;
    this.status = status;
    this.code = code;
    this.detail = detail;
    this.errors = errors;
    const metaRequestId = first?.meta?.requestId;
    this.requestId = init.requestId ?? (typeof metaRequestId === 'string' ? metaRequestId : null);
    this.retryAfterMs = init.retryAfterMs ?? null;
  }
}

function describe(kind: ApiErrorKind, status: number | null, code: string | null, detail: string | null): string {
  switch (kind) {
    case 'timeout':
      return 'The request timed out';
    case 'network':
      return 'The request could not reach the server';
    case 'refused':
      return detail ?? 'The client refused this destination';
    case 'session-ended':
      return 'There is no session to send the request with';
    case 'too-large':
      return 'The answer is larger than the limit';
    case 'unsupported':
      return 'The answer is a stream';
    case 'http':
      return [status, code, detail].filter((part) => part !== null).join(' ');
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

/** What the user sees for an error (spec p1/11 → Errors, one mapping). */
export type ErrorClass =
  | 'unauthorized'
  | 'forbidden'
  | 'read-only'
  | 'tenant-not-found'
  | 'not-found'
  | 'stale-write'
  | 'confirmation-required'
  | 'unique-violation'
  | 'field-errors'
  | 'invalid-query'
  | 'busy'
  | 'other';

const FIELD_POINTER = '/data/attributes/';
const RELATIONSHIP_POINTER = /^\/data\/relationships\/([^/]+)(?:\/.*)?$/;

/** The field a body error is about: `/data/attributes/<f>` or `/data/relationships/<f>[/…]` (a reference, spec p2/40 D6). */
function pointerField(pointer: string | undefined): string | null {
  if (pointer === undefined) {
    return null;
  }
  if (pointer.startsWith(FIELD_POINTER) && pointer.length > FIELD_POINTER.length) {
    return pointer.slice(FIELD_POINTER.length);
  }
  return RELATIONSHIP_POINTER.exec(pointer)?.[1] ?? null;
}

export function classifyError(error: unknown): ErrorClass {
  if (!(error instanceof ApiError)) {
    return 'other';
  }
  if (error.kind === 'timeout' || error.kind === 'network') {
    return 'busy';
  }
  if (error.kind === 'session-ended') {
    return 'unauthorized';
  }
  if (error.kind !== 'http') {
    return 'other';
  }
  switch (error.status) {
    case 400:
      if (error.errors.some((item) => item.source?.header !== undefined)) return 'other';
      if (error.code === 'INVALID_QUERY' || error.errors.some((item) => item.source?.parameter !== undefined)) {
        return 'invalid-query';
      }
      if (error.errors.some((e) => pointerField(e.source?.pointer) !== null)) {
        return 'field-errors';
      }
      return 'other';
    case 401:
      return 'unauthorized';
    case 403:
      if (error.code === 'CLIENT_ID_UNSUPPORTED') return 'other';
      return error.code === 'READ_ONLY_COLLECTION' ? 'read-only' : 'forbidden';
    case 404:
      return error.code === 'TENANT_NOT_FOUND' ? 'tenant-not-found' : 'not-found';
    case 409:
      switch (error.code) {
        case 'STALE_WRITE':
          return 'stale-write';
        case 'CONFIRMATION_REQUIRED':
          return 'confirmation-required';
        case 'UNIQUE_VIOLATION':
          return 'unique-violation';
        default:
          return 'other';
      }
    case 422:
      // A validation rule's refusal (spec p2/26): at its field, or `_record`, which no form holds.
      return error.errors.some((e) => pointerField(e.source?.pointer) !== null) ? 'field-errors' : 'other';
    case 503:
      return 'busy';
    default:
      return 'other';
  }
}

/**
 * The field errors of a `400`, a `422` or a `409` `UNIQUE_VIOLATION`: `/data/attributes/<f>` and
 * `/data/relationships/<f>/…` → the messages for `<f>`; every other error goes to `summary`.
 */
export function fieldErrors(error: ApiError): { fields: Record<string, string[]>; summary: string[] } {
  const fields: Record<string, string[]> = {};
  const summary: string[] = [];
  for (const e of error.errors) {
    const message = e.detail ?? e.title ?? '';
    const field = pointerField(e.source?.pointer);
    if (field !== null) {
      const messages = fields[field] ?? [];
      messages.push(message);
      fields[field] = messages;
    } else {
      summary.push(message);
    }
  }
  return { fields, summary };
}
