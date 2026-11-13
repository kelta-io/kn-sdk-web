/**
 * The module route call (kn-dev spec p4/14 C15, spec p4/06): how the shell's bridge host calls a
 * module's own routes as the signed-in person, for a module UI that runs isolated.
 *
 * - Destination: only `/{slug}/modules/<moduleId>` and `/{slug}/modules/<moduleId>/…` on the
 *   client's own origin and slug. Every other path, an absolute URL or another slug is refused
 *   before `fetch` (`refused`). Each segment is RFC 3986 `pchar`; no dot segment, no empty
 *   segment, no `?`, `#`, `\` or control character, and no percent-encoded `/`, `\` or `.`, so the
 *   path cannot leave the module's prefix however it is decoded.
 * - The query is a list of `[name, value]` pairs, sent in order as
 *   `encodeURIComponent(name)=encodeURIComponent(value)` joined by `&` (spec p4/06 forwards it
 *   byte for byte).
 * - Request headers: only `content-type`, `accept` and `idempotency-key`; `Authorization` is the
 *   client's own, sent only here and to the workspace API.
 * - No `401` handling: an answer is returned as answered, a `401` included. The call never
 *   refreshes after an answer, never resends, never retries (a read or a write) and never calls
 *   `session.unauthorized()`: a module's answer must not sign the person out.
 * - Before sending, the token is refreshed only when it is already past its `exp` (a JWT claim;
 *   a token without one is sent as is). With no session, no token or a failed refresh nothing is
 *   sent: `session-ended`.
 * - The client's timeout covers the fetch and the body read; the caller's signal is combined.
 *   A `text/event-stream` answer is aborted (`unsupported`), and a body over `maxBodyBytes` is
 *   aborted (`too-large`).
 */
import type { ApiSession } from './client.ts';
import { type Destination, SLUG_PATTERN } from './destination.ts';
import { ApiError } from './errors.ts';

export const MODULE_ROUTE_METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;
export type ModuleRouteMethod = (typeof MODULE_ROUTE_METHODS)[number];

/** The request headers a module route call may set (lower case). */
export const MODULE_ROUTE_HEADERS = ['content-type', 'accept', 'idempotency-key'] as const;
export type ModuleRouteHeader = (typeof MODULE_ROUTE_HEADERS)[number];

/** `ui-bridge.v1`'s answer body limit, the default of `maxBodyBytes`. */
export const MODULE_ROUTE_MAX_BODY_BYTES = 4_194_304;

/** Annex A's module id grammar. */
const MODULE_ID = /^[a-z][a-z0-9-]{1,62}$/;
/** One RFC 3986 `pchar` segment: unreserved, sub-delims, `:`, `@`, or `%` and two hex digits. */
const SEGMENT = /^(?:[A-Za-z0-9\-._~!$&'()*+,;=:@]|%[0-9A-Fa-f]{2})+$/;
/** A percent-encoded `/`, `\` or `.`. */
const ENCODED_SEPARATOR = /%(?:2f|5c|2e)/i;

export interface ModuleRouteRequest {
  readonly method: ModuleRouteMethod;
  /** `/{slug}/modules/<moduleId>` or below, for the client's own slug. */
  readonly path: string;
  readonly query?: ReadonlyArray<readonly [string, string]>;
  /** Only `content-type`, `accept` and `idempotency-key`, in any case. */
  readonly headers?: Readonly<Record<string, string>>;
  /** Only with `POST`, `PUT`, `PATCH` and `DELETE`. */
  readonly body?: string | ArrayBuffer;
  readonly signal?: AbortSignal;
  /** The answer body limit; default `MODULE_ROUTE_MAX_BODY_BYTES`. */
  readonly maxBodyBytes?: number;
}

export interface ModuleRouteResponse {
  /** As answered, a `401` included. */
  readonly status: number;
  /** Every answer header; the caller picks what it passes on. */
  readonly headers: Headers;
  /** The whole body; empty for `HEAD` and a body-less answer. */
  readonly body: ArrayBuffer;
  /** `X-Request-Id`. */
  readonly requestId: string | null;
}

export interface ModuleRouteDeps {
  readonly destination: Destination;
  readonly fetch: typeof fetch;
  readonly timeoutMs: () => number;
  readonly session: ApiSession | undefined;
  /** Epoch milliseconds. */
  readonly now: () => number;
}

function refused(detail: string): ApiError {
  return new ApiError({ kind: 'refused', message: detail, errors: [{ detail }] });
}

/** `{origin}{path}` and the query, for a path under `/{slug}/modules/<moduleId>`; refuses anything else. */
export function moduleRouteUrl(
  destination: Destination,
  path: unknown,
  query: ReadonlyArray<readonly [string, string]> = [],
): URL {
  if (!SLUG_PATTERN.test(destination.slug)) {
    throw refused('Refused: the client has no workspace slug');
  }
  if (typeof path !== 'string') {
    throw refused('Refused: a module route path is a string');
  }
  const prefix = `/${destination.slug}/modules/`;
  if (!path.startsWith(prefix)) {
    throw refused(`Refused: only paths under ${prefix}<moduleId> are module routes`);
  }
  const [moduleId, ...rest] = path.slice(prefix.length).split('/');
  if (moduleId === undefined || !MODULE_ID.test(moduleId)) {
    throw refused('Refused: the path does not name a module id');
  }
  for (const segment of rest) {
    if (!SEGMENT.test(segment) || segment === '.' || segment === '..' || ENCODED_SEPARATOR.test(segment)) {
      throw refused('Refused: the path has an empty, dot or encoded-separator segment, or a character outside pchar');
    }
  }
  if (!Array.isArray(query)) {
    throw refused('Refused: the query is a list of [name, value] pairs');
  }
  const pairs: string[] = [];
  for (const pair of query) {
    if (!Array.isArray(pair) || pair.length !== 2 || typeof pair[0] !== 'string' || typeof pair[1] !== 'string') {
      throw refused('Refused: the query is a list of [name, value] pairs');
    }
    pairs.push(`${encodeURIComponent(pair[0])}=${encodeURIComponent(pair[1])}`);
  }
  const search = pairs.length === 0 ? '' : `?${pairs.join('&')}`;
  const url = new URL(`${destination.origin}${path}${search}`);
  // The URL parser must not have changed the path or the query (normalization would move the token).
  if (url.origin !== destination.origin || url.pathname !== path || url.search !== search) {
    throw refused('Refused: the path does not stay under the module route prefix');
  }
  return url;
}

function requestHeaders(headers: Readonly<Record<string, string>> | undefined): Headers {
  const out = new Headers();
  if (headers === undefined) {
    return out;
  }
  if (typeof headers !== 'object' || headers === null) {
    throw refused('Refused: headers are an object');
  }
  const allowed = new Set<string>(MODULE_ROUTE_HEADERS);
  for (const [name, value] of Object.entries(headers)) {
    if (!allowed.has(name.toLowerCase())) {
      throw refused(`Refused: a module route call sets only ${MODULE_ROUTE_HEADERS.join(', ')}`);
    }
    // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what it refuses
    if (typeof value !== 'string' || /[\u0000-\u001f\u007f]/.test(value)) {
      throw refused('Refused: a header value is a string with no control character');
    }
    out.set(name, value);
  }
  return out;
}

/** The access token's `exp` (a JWT claim) in epoch ms, or null when it has none or is no JWT. */
export function tokenExpiry(token: string): number | null {
  const payload = token.split('.')[1];
  if (payload === undefined || !/^[A-Za-z0-9_-]+$/.test(payload)) {
    return null;
  }
  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const json: unknown = JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')));
    const exp = typeof json === 'object' && json !== null ? (json as { exp?: unknown }).exp : undefined;
    return typeof exp === 'number' && Number.isFinite(exp) ? exp * 1000 : null;
  } catch {
    return null;
  }
}

const sessionEnded = (): ApiError => new ApiError({ kind: 'session-ended' });

/** The token to send: refreshed first only when it is already past `exp`; none is `session-ended`. */
async function tokenToSend(deps: ModuleRouteDeps): Promise<string> {
  const session = deps.session;
  const token = session?.accessToken();
  if (session === undefined || token === undefined || token === '') {
    throw sessionEnded();
  }
  const expiry = tokenExpiry(token);
  if (expiry === null || expiry > deps.now()) {
    return token;
  }
  const refreshed = await session.refresh().catch(() => false);
  const fresh = refreshed ? session.accessToken() : undefined;
  if (fresh === undefined || fresh === '') {
    throw sessionEnded();
  }
  return fresh;
}

const isAborted = (signal: AbortSignal | undefined): boolean => signal?.aborted === true;

function mediaType(contentType: string | null): string {
  return contentType?.split(';')[0]?.trim().toLowerCase() ?? '';
}

/** Reads `response`'s body up to `limit` bytes; one more is `too-large`. */
async function readLimited(response: Response, limit: number, controller: AbortController): Promise<ArrayBuffer> {
  const declared = Number(response.headers.get('Content-Length') ?? Number.NaN);
  if (Number.isFinite(declared) && declared > limit) {
    controller.abort();
    throw new ApiError({ kind: 'too-large', status: response.status });
  }
  if (response.body === null) {
    return new ArrayBuffer(0);
  }
  const reader = response.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    size += value.byteLength;
    if (size > limit) {
      controller.abort();
      await reader.cancel().catch(() => {});
      throw new ApiError({ kind: 'too-large', status: response.status });
    }
    parts.push(value);
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    body.set(part, offset);
    offset += part.byteLength;
  }
  return body.buffer;
}

export async function sendModuleRoute(
  deps: ModuleRouteDeps,
  request: ModuleRouteRequest,
): Promise<ModuleRouteResponse> {
  if (!(MODULE_ROUTE_METHODS as readonly string[]).includes(request.method)) {
    throw refused(`Refused: a module route call is one of ${MODULE_ROUTE_METHODS.join(', ')}`);
  }
  const url = moduleRouteUrl(deps.destination, request.path, request.query);
  const headers = requestHeaders(request.headers);
  const hasBody = request.body !== undefined;
  if (hasBody && (request.method === 'GET' || request.method === 'HEAD')) {
    throw refused('Refused: a GET or HEAD has no body');
  }
  if (
    hasBody &&
    typeof request.body !== 'string' &&
    !(request.body instanceof ArrayBuffer) &&
    Object.prototype.toString.call(request.body) !== '[object ArrayBuffer]'
  ) {
    throw refused('Refused: a body is a string or an ArrayBuffer');
  }
  const limit = request.maxBodyBytes ?? MODULE_ROUTE_MAX_BODY_BYTES;
  const callerSignal = request.signal;
  if (isAborted(callerSignal)) {
    throw callerSignal?.reason;
  }
  const token = await tokenToSend(deps);
  if (isAborted(callerSignal)) {
    throw callerSignal?.reason;
  }
  headers.set('Authorization', `Bearer ${token}`);

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, deps.timeoutMs());
  const onCallerAbort = (): void => controller.abort(callerSignal?.reason);
  callerSignal?.addEventListener('abort', onCallerAbort, { once: true });
  const failure = (error: unknown, status?: number, requestId?: string | null): unknown => {
    if (error instanceof ApiError) {
      return error;
    }
    if (timedOut) {
      return new ApiError({ kind: 'timeout', status: status ?? null, requestId: requestId ?? null });
    }
    if (isAborted(callerSignal)) {
      return callerSignal?.reason;
    }
    return new ApiError({
      kind: 'network',
      status: status ?? null,
      requestId: requestId ?? null,
      ...(error instanceof Error ? { message: error.message } : {}),
    });
  };

  try {
    let response: Response;
    try {
      response = await deps.fetch(url.toString(), {
        method: request.method,
        headers,
        ...(hasBody ? { body: request.body } : {}),
        signal: controller.signal,
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
      });
    } catch (error) {
      throw failure(error);
    }
    const requestId = response.headers.get('X-Request-Id');
    if (mediaType(response.headers.get('Content-Type')) === 'text/event-stream') {
      controller.abort();
      await response.body?.cancel().catch(() => {});
      throw new ApiError({ kind: 'unsupported', status: response.status, requestId });
    }
    let body: ArrayBuffer;
    try {
      body = request.method === 'HEAD' ? new ArrayBuffer(0) : await readLimited(response, limit, controller);
    } catch (error) {
      throw failure(error, response.status, requestId);
    }
    return { status: response.status, headers: response.headers, body, requestId };
  } finally {
    clearTimeout(timer);
    callerSignal?.removeEventListener('abort', onCallerAbort);
  }
}
