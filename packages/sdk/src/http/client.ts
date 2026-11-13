/**
 * The workspace API client (spec p1/11 → Sign-in, tokens, refresh, sign-out → HTTP client):
 * `@kn/sdk` v0 of `sdk.client`, used by the shell and every block.
 *
 * - Destination: `destination.ts` (paths under `/api/` only, the `/{slug}` prefix added here,
 *   the app origin only; links reduced to path and query).
 * - JSON:API 1.1 only (spec p2/40 → The rule, as checks): every request sends
 *   `Accept: application/vnd.api+json`, a body goes as `Content-Type: application/vnd.api+json`
 *   (no parameter), and a `2xx` body must be `application/vnd.api+json` (anything else is an
 *   `INVALID_RESPONSE` error, never data). Error objects are read only from JSON:API responses.
 *   There is no `PUT`: an update is `PATCH`.
 * - `Authorization: Bearer` only when a session exists and has a token.
 * - Every call has a timeout (`timeoutMs()`), combined with the caller's signal; the timer also
 *   covers reading the body.
 * - Reads retry `503`, timeouts and network failures (`retry.ts`); writes never retry.
 * - `401` with a session: one `session.refresh()`, then the request once more (writes too: a
 *   `401` is decided before any effect, spec p1/08 request contract); a `401` that survives calls
 *   `session.unauthorized()`. Before a session exists there is no `401` handler at all (boot
 *   shows `bootstrap-error`, never sign-in).
 * - `moduleRoute` (kn-dev spec p4/14 C15, `moduleRoute.ts`) is the one call outside `/api/`: a
 *   module's own routes under `/{slug}/modules/<moduleId>`, with the same token and timeout and
 *   none of the `401` handling above.
 */
import { apiUrl, type Destination, linkUrl, type QueryParams, SLUG_PATTERN, validatedOrigin } from './destination.ts';
import { ApiError, type ApiErrorObject } from './errors.ts';
import { type ModuleRouteRequest, type ModuleRouteResponse, sendModuleRoute } from './moduleRoute.ts';
import { MAX_READ_RETRIES, parseRetryAfter, retryWait } from './retry.ts';

export interface ApiSession {
  /** The access token, or undefined (no session: no Authorization header). */
  accessToken(): string | undefined;
  /**
   * One refresh after a `401`. Resolves `true` when a new token is stored, `false` when the
   * session cannot be refreshed (the client then calls `unauthorized()`). A rejection is a
   * transient failure: the client rethrows the `401` and leaves the session alone.
   */
  refresh(): Promise<boolean>;
  /** A `401` survived the refresh, or none was possible: end the session (loop-guarded trip). */
  unauthorized(): void;
}

export interface ApiClientOptions {
  /** The workspace; the client adds the `/{slug}` prefix itself. */
  slug: string;
  /** `window.location.origin`. */
  origin: string;
  /** `ui.http.timeout-ms`; 30 000 before settings load. */
  timeoutMs: () => number;
  /** Absent before sign-in: no token and no `401` handler. */
  session?: ApiSession;
  fetch?: typeof fetch;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  random?: () => number;
  /** Epoch milliseconds, for `moduleRoute`'s token expiry check; default `Date.now`. */
  now?: () => number;
}

export interface RequestOptions {
  query?: QueryParams;
  signal?: AbortSignal;
}

export interface WriteOptions extends RequestOptions {
  ifMatch?: string;
}

export interface ApiResponse<T> {
  status: number;
  /** The parsed JSON body; `undefined` for an empty body (`204`). */
  data: T;
  etag: string | null;
  /** `Location` (a `201` create: equal to the new resource's `links.self`). */
  location: string | null;
  /** `X-Request-Id`. */
  requestId: string | null;
}

export type ApiPath = `/api/${string}`;

export interface ApiClient {
  readonly slug: string;
  get<T>(path: ApiPath, options?: RequestOptions): Promise<ApiResponse<T>>;
  getLink<T>(link: string, options?: RequestOptions): Promise<ApiResponse<T>>;
  post<T>(path: ApiPath, body: unknown, options?: WriteOptions): Promise<ApiResponse<T>>;
  patch<T>(path: ApiPath, body: unknown, options?: WriteOptions): Promise<ApiResponse<T>>;
  delete<T>(path: ApiPath, options?: WriteOptions): Promise<ApiResponse<T>>;
  /**
   * A call to a module's own route (kn-dev spec p4/14 C15): only `/{slug}/modules/<moduleId>`
   * and below, any status returned as answered, no `401` handling, no retry.
   */
  moduleRoute(request: ModuleRouteRequest): Promise<ModuleRouteResponse>;
}

export const JSON_API = 'application/vnd.api+json';
export const DEFAULT_TIMEOUT_MS = 30_000;

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

interface Prepared {
  method: Method;
  url: URL;
  body?: string;
  ifMatch?: string;
  signal?: AbortSignal;
}

function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted === true) {
      reject(signal.reason);
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    function onAbort(): void {
      clearTimeout(timer);
      reject(signal?.reason);
    }
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/** Read through a function, so a check after an `await` is not narrowed by an earlier one. */
function isAborted(signal: AbortSignal | undefined): boolean {
  return signal?.aborted === true;
}

function mediaType(contentType: string | null): string {
  return contentType?.split(';')[0]?.trim().toLowerCase() ?? '';
}

/** The JSON:API media type, the only one a `2xx` body may have (spec p2/40 rule 1). */
function isJsonApi(contentType: string | null): boolean {
  return mediaType(contentType) === JSON_API;
}

function errorObjects(body: unknown): ApiErrorObject[] {
  if (typeof body === 'object' && body !== null && Array.isArray((body as { errors?: unknown }).errors)) {
    return ((body as { errors: unknown[] }).errors as unknown[]).filter(
      (e): e is ApiErrorObject => typeof e === 'object' && e !== null,
    );
  }
  return [];
}

export function createApiClient(options: ApiClientOptions): ApiClient {
  if (!SLUG_PATTERN.test(options.slug)) {
    throw new TypeError(`createApiClient: '${options.slug}' is not a workspace slug`);
  }
  const origin = validatedOrigin(options.origin);
  const destination: Destination = { origin, slug: options.slug };
  const fetchFn = options.fetch ?? globalThis.fetch.bind(globalThis);
  const sleep = options.sleep ?? defaultSleep;
  const random = options.random ?? Math.random;
  const session = options.session;

  /** One fetch: headers, timeout, body read and parse. */
  async function sendOnce<T>(request: Prepared): Promise<ApiResponse<T>> {
    const headers = new Headers({ Accept: JSON_API });
    const token = session?.accessToken();
    if (token !== undefined && token !== '') {
      headers.set('Authorization', `Bearer ${token}`);
    }
    if (request.body !== undefined) {
      headers.set('Content-Type', JSON_API);
    }
    if (request.ifMatch !== undefined) {
      headers.set('If-Match', request.ifMatch);
    }

    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, options.timeoutMs());
    const callerSignal = request.signal;
    const onCallerAbort = (): void => controller.abort(callerSignal?.reason);
    if (callerSignal !== undefined && isAborted(callerSignal)) {
      clearTimeout(timer);
      throw callerSignal.reason;
    }
    callerSignal?.addEventListener('abort', onCallerAbort, { once: true });

    try {
      let response: Response;
      try {
        response = await fetchFn(request.url.toString(), {
          method: request.method,
          headers,
          ...(request.body === undefined ? {} : { body: request.body }),
          signal: controller.signal,
          credentials: 'omit',
          redirect: 'error',
          referrerPolicy: 'no-referrer',
        });
      } catch (error) {
        if (timedOut) {
          throw new ApiError({ kind: 'timeout' });
        }
        if (callerSignal !== undefined && isAborted(callerSignal)) {
          throw callerSignal.reason;
        }
        throw new ApiError({ kind: 'network', ...(error instanceof Error ? { message: error.message } : {}) });
      }

      const requestId = response.headers.get('X-Request-Id');
      let text: string;
      try {
        text = await response.text();
      } catch (error) {
        if (timedOut) {
          throw new ApiError({ kind: 'timeout', status: response.status, requestId });
        }
        if (callerSignal !== undefined && isAborted(callerSignal)) {
          throw callerSignal.reason;
        }
        throw new ApiError({ kind: 'network', status: response.status, requestId, message: String(error) });
      }

      let body: unknown;
      let parsed = false;
      const contentType = response.headers.get('Content-Type');
      if (text.length > 0 && isJsonApi(contentType)) {
        try {
          body = JSON.parse(text);
          parsed = true;
        } catch {
          parsed = false;
        }
      }

      if (!response.ok) {
        throw new ApiError({
          kind: 'http',
          status: response.status,
          errors: parsed ? errorObjects(body) : [],
          requestId,
          retryAfterMs: parseRetryAfter(response.headers.get('Retry-After')),
        });
      }
      const validDocument =
        parsed &&
        typeof body === 'object' &&
        body !== null &&
        !Array.isArray(body) &&
        ('data' in body || 'meta' in body) &&
        !('errors' in body);
      if (text.length > 0 && !validDocument) {
        // A 2xx that is not a JSON:API document (an HTML page from a misrouted path, plain JSON
        // from something that is not the API) is never handed on as data.
        throw new ApiError({
          kind: 'http',
          status: response.status,
          requestId,
          errors: [{ code: 'INVALID_RESPONSE', detail: 'The response is not a JSON:API document' }],
        });
      }
      return {
        status: response.status,
        data: body as T,
        etag: response.headers.get('ETag'),
        location: response.headers.get('Location'),
        requestId,
      };
    } finally {
      clearTimeout(timer);
      callerSignal?.removeEventListener('abort', onCallerAbort);
    }
  }

  /** `401` handling: only with a session; one refresh and one resend per request. */
  async function sendAuthorized<T>(request: Prepared): Promise<ApiResponse<T>> {
    try {
      return await sendOnce<T>(request);
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401 || error.kind !== 'http' || session === undefined) {
        throw error;
      }
      const refreshed = await session.refresh().catch(() => null);
      if (refreshed === null) {
        throw error;
      }
      if (!refreshed) {
        session.unauthorized();
        throw error;
      }
      try {
        return await sendOnce<T>(request);
      } catch (retryError) {
        if (retryError instanceof ApiError && retryError.kind === 'http' && retryError.status === 401) {
          session.unauthorized();
        }
        throw retryError;
      }
    }
  }

  /** Reads: at most `MAX_READ_RETRIES` retries of `503`, timeouts and network failures. */
  async function sendRead<T>(request: Prepared): Promise<ApiResponse<T>> {
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await sendAuthorized<T>(request);
      } catch (error) {
        const retryable =
          error instanceof ApiError &&
          (error.kind === 'timeout' || error.kind === 'network' || (error.kind === 'http' && error.status === 503));
        if (!retryable || attempt >= MAX_READ_RETRIES) {
          throw error;
        }
        await sleep(retryWait(attempt, error.retryAfterMs, random), request.signal);
      }
    }
  }

  function write<T>(method: Method, path: ApiPath, body: unknown, writeOptions: WriteOptions | undefined) {
    const url = apiUrl(destination, path, writeOptions?.query);
    return sendAuthorized<T>({
      method,
      url,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      ...(writeOptions?.ifMatch === undefined ? {} : { ifMatch: writeOptions.ifMatch }),
      ...(writeOptions?.signal === undefined ? {} : { signal: writeOptions.signal }),
    });
  }

  return {
    slug: options.slug,
    async get<T>(path: ApiPath, requestOptions?: RequestOptions) {
      const url = apiUrl(destination, path, requestOptions?.query);
      return sendRead<T>({
        method: 'GET',
        url,
        ...(requestOptions?.signal === undefined ? {} : { signal: requestOptions.signal }),
      });
    },
    async getLink<T>(link: string, requestOptions?: RequestOptions) {
      const url = linkUrl(destination, link, requestOptions?.query);
      return sendRead<T>({
        method: 'GET',
        url,
        ...(requestOptions?.signal === undefined ? {} : { signal: requestOptions.signal }),
      });
    },
    async post<T>(path: ApiPath, body: unknown, writeOptions?: WriteOptions) {
      return write<T>('POST', path, body, writeOptions);
    },
    async patch<T>(path: ApiPath, body: unknown, writeOptions?: WriteOptions) {
      return write<T>('PATCH', path, body, writeOptions);
    },
    async delete<T>(path: ApiPath, writeOptions?: WriteOptions) {
      return write<T>('DELETE', path, undefined, writeOptions);
    },
    async moduleRoute(request: ModuleRouteRequest) {
      return sendModuleRoute(
        { destination, fetch: fetchFn, timeoutMs: options.timeoutMs, session, now: options.now ?? Date.now },
        request,
      );
    },
  };
}
