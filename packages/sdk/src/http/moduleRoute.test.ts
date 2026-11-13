// `moduleRoute` (kn-dev spec p4/14 C15, §6 C15): only `/{slug}/modules/<id>` and below,
// `Authorization` only there, refusals before `fetch`, no `401` handling, a refresh before sending
// only for a token past `exp`, no retry.
import { describe, expect, it, vi } from 'vitest';
import { type ApiSession, createApiClient } from './client.ts';
import { ApiError } from './errors.ts';
import { tokenExpiry } from './moduleRoute.ts';

const ORIGIN = 'https://app.example.com';
const NOW = Date.UTC(2026, 10, 13, 12, 0, 0);

interface Call {
  url: string;
  init: RequestInit;
  headers: Headers;
}

function fakeFetch(...responders: ((call: Call) => Response | Promise<Response>)[]) {
  const calls: Call[] = [];
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const call = { url: String(input), init: init ?? {}, headers: new Headers(init?.headers) };
    calls.push(call);
    const responder = responders[Math.min(calls.length - 1, responders.length - 1)];
    if (responder === undefined) {
      throw new Error('no responder');
    }
    return responder(call);
  });
  return { fetch: fn as unknown as typeof fetch, calls };
}

const base64url = (value: string): string => btoa(value).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** A JWT-shaped token whose `exp` is `expSeconds`; the signature is not read. */
const jwt = (expSeconds: number, name = 'a'): string =>
  `${base64url('{"alg":"ES256"}')}.${base64url(JSON.stringify({ sub: name, exp: expSeconds }))}.sig`;

const LIVE = jwt(NOW / 1000 + 300, 'live');
const EXPIRED = jwt(NOW / 1000 - 1, 'expired');
const FRESH = jwt(NOW / 1000 + 900, 'fresh');

function session(token: string | null = LIVE, refreshTo: string | false | 'reject' = FRESH) {
  let current = token ?? undefined;
  const refresh = vi.fn(async () => {
    if (refreshTo === 'reject') {
      throw new Error('offline');
    }
    if (refreshTo === false) {
      return false;
    }
    current = refreshTo;
    return true;
  });
  const unauthorized = vi.fn();
  const value: ApiSession = { accessToken: () => current, refresh, unauthorized };
  return { session: value, refresh, unauthorized };
}

/** `null`: no session at all. */
function client(fetchFn: typeof fetch, apiSession: ApiSession | null = session().session, timeoutMs = 1000) {
  return createApiClient({
    slug: 'acme',
    origin: ORIGIN,
    timeoutMs: () => timeoutMs,
    fetch: fetchFn,
    now: () => NOW,
    ...(apiSession === null ? {} : { session: apiSession }),
  });
}

const text = (status: number, body = '', headers: Record<string, string> = {}): Response =>
  new Response(status === 204 || status === 304 ? null : body, { status, headers });

const decode = (buffer: ArrayBuffer): string => new TextDecoder().decode(buffer);

describe('destination', () => {
  it.each([
    ['/acme/modules/acc-example', `${ORIGIN}/acme/modules/acc-example`],
    ['/acme/modules/acc-example/series', `${ORIGIN}/acme/modules/acc-example/series`],
    ['/acme/modules/acc-example/a/b:c@d/%41', `${ORIGIN}/acme/modules/acc-example/a/b:c@d/%41`],
  ])('sends %s to the app origin', async (path, url) => {
    const { fetch, calls } = fakeFetch(() => text(200, 'ok'));
    const answer = await client(fetch).moduleRoute({ method: 'GET', path });
    expect(calls.map((call) => call.url)).toEqual([url]);
    expect(answer.status).toBe(200);
    expect(decode(answer.body)).toBe('ok');
  });

  it('sends the query as encodeURIComponent pairs, in order', async () => {
    const { fetch, calls } = fakeFetch(() => text(200));
    await client(fetch).moduleRoute({
      method: 'GET',
      path: '/acme/modules/acc-example/series',
      query: [
        ['b', 'x y'],
        ['a', '1&2=3'],
        ['b', 'é/?#'],
      ],
    });
    expect(calls[0]?.url).toBe(`${ORIGIN}/acme/modules/acc-example/series?b=x%20y&a=1%262%3D3&b=%C3%A9%2F%3F%23`);
  });

  it.each([
    ['https://evil.example.com/acme/modules/acc-example'],
    [`${ORIGIN}/acme/modules/acc-example`],
    ['//evil.example.com/acme/modules/acc-example'],
    ['/other/modules/acc-example'],
    ['/acme/api/accounts'],
    ['/acme/modules'],
    ['/acme/modules/'],
    ['/acme/modules/Acc'],
    ['/acme/modules/a'],
    ['/acme/modules/acc-example/'],
    ['/acme/modules/acc-example//x'],
    ['/acme/modules/acc-example/../other'],
    ['/acme/modules/acc-example/./x'],
    ['/acme/modules/acc-example/%2e%2e/other'],
    ['/acme/modules/acc-example/a%2Fb'],
    ['/acme/modules/acc-example/a%5cb'],
    ['/acme/modules/acc-example/a\\b'],
    ['/acme/modules/acc-example/a?b=1'],
    ['/acme/modules/acc-example/a#b'],
    ['/acme/modules/acc-example/a b'],
    ['/acme/modules/acc-example/a%zz'],
    ['/acme/modules/acc-example/a\u0000'],
    ['acme/modules/acc-example'],
    [42],
  ])('refuses %s before fetch', async (path) => {
    const { fetch, calls } = fakeFetch(() => text(200));
    const error = await client(fetch)
      .moduleRoute({ method: 'GET', path: path as string })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).kind).toBe('refused');
    expect(calls).toHaveLength(0);
  });

  it.each([
    ['a method outside the list', { method: 'TRACE' as 'GET' }],
    ['a body on GET', { method: 'GET' as const, body: 'x' }],
    ['a body on HEAD', { method: 'HEAD' as const, body: 'x' }],
    ['a header outside the list', { method: 'GET' as const, headers: { authorization: 'Bearer other' } }],
    ['a Kn-* header', { method: 'GET' as const, headers: { 'Kn-Assertion': 'x' } }],
    ['a cookie', { method: 'GET' as const, headers: { cookie: 'a=b' } }],
    ['a query that is not pairs', { method: 'GET' as const, query: [['a']] as unknown as [string, string][] }],
  ])('refuses %s before fetch', async (_name, request) => {
    const { fetch, calls } = fakeFetch(() => text(200));
    await expect(client(fetch).moduleRoute({ path: '/acme/modules/acc-example/x', ...request })).rejects.toMatchObject({
      kind: 'refused',
    });
    expect(calls).toHaveLength(0);
  });
});

describe('headers and body', () => {
  it('sends Authorization with the access token, only the three headers, and no credentials', async () => {
    const { fetch, calls } = fakeFetch(() => text(201, '{}', { 'Content-Type': 'application/json' }));
    const answer = await client(fetch).moduleRoute({
      method: 'POST',
      path: '/acme/modules/acc-example/notes',
      headers: { 'Content-Type': 'application/json', accept: 'application/json', 'Idempotency-Key': 'k-1' },
      body: '{"a":1}',
    });
    const call = calls[0];
    expect(call?.headers.get('Authorization')).toBe(`Bearer ${LIVE}`);
    expect([...(call?.headers.keys() ?? [])].sort()).toEqual([
      'accept',
      'authorization',
      'content-type',
      'idempotency-key',
    ]);
    expect(call?.init.body).toBe('{"a":1}');
    expect(call?.init.credentials).toBe('omit');
    expect(call?.init.redirect).toBe('error');
    expect(call?.init.referrerPolicy).toBe('no-referrer');
    expect(answer.status).toBe(201);
    expect(answer.headers.get('content-type')).toBe('application/json');
  });

  it('sends an ArrayBuffer body as is, and HEAD reads no body', async () => {
    const { fetch, calls } = fakeFetch(
      () => text(200),
      () => text(200, 'ignored'),
    );
    const bytes = new Uint8Array([1, 2, 3]).buffer;
    await client(fetch).moduleRoute({ method: 'PUT', path: '/acme/modules/acc-example/blob', body: bytes });
    expect(calls[0]?.init.body).toBe(bytes);
    const head = await client(fetch).moduleRoute({ method: 'HEAD', path: '/acme/modules/acc-example/blob' });
    expect(head.body.byteLength).toBe(0);
  });

  it('the workspace API calls still send Authorization; nothing else does', async () => {
    const { fetch, calls } = fakeFetch(
      () => new Response('{"meta":{}}', { status: 200, headers: { 'Content-Type': 'application/vnd.api+json' } }),
    );
    const api = client(fetch);
    await api.get('/api/me');
    await expect(api.getLink('/acme/modules/acc-example')).rejects.toMatchObject({ kind: 'refused' });
    expect(calls.map((call) => call.url)).toEqual([`${ORIGIN}/acme/api/me`]);
  });
});

describe('no 401 handling', () => {
  it('a 401 is returned as answered: no refresh, no resend, the session kept', async () => {
    const { session: apiSession, refresh, unauthorized } = session();
    const { fetch, calls } = fakeFetch(() => text(401, 'no', { 'WWW-Authenticate': 'Bearer' }));
    const answer = await client(fetch, apiSession).moduleRoute({ method: 'GET', path: '/acme/modules/acc-example' });
    expect(answer.status).toBe(401);
    expect(decode(answer.body)).toBe('no');
    expect(calls).toHaveLength(1);
    expect(refresh).not.toHaveBeenCalled();
    expect(unauthorized).not.toHaveBeenCalled();
  });

  it('a write answered 401 is not resent either', async () => {
    const { session: apiSession, refresh, unauthorized } = session();
    const { fetch, calls } = fakeFetch(() => text(401));
    const answer = await client(fetch, apiSession).moduleRoute({
      method: 'POST',
      path: '/acme/modules/acc-example/notes',
      body: 'x',
    });
    expect(answer.status).toBe(401);
    expect(calls).toHaveLength(1);
    expect(refresh).not.toHaveBeenCalled();
    expect(unauthorized).not.toHaveBeenCalled();
  });
});

describe('the token before sending', () => {
  it('a live token is sent with no refresh', async () => {
    const { session: apiSession, refresh } = session(LIVE);
    const { fetch, calls } = fakeFetch(() => text(200));
    await client(fetch, apiSession).moduleRoute({ method: 'GET', path: '/acme/modules/acc-example' });
    expect(refresh).not.toHaveBeenCalled();
    expect(calls[0]?.headers.get('Authorization')).toBe(`Bearer ${LIVE}`);
  });

  it('a token past exp is refreshed once before sending, and the new one is sent', async () => {
    const { session: apiSession, refresh, unauthorized } = session(EXPIRED, FRESH);
    const { fetch, calls } = fakeFetch(() => text(200));
    await client(fetch, apiSession).moduleRoute({ method: 'GET', path: '/acme/modules/acc-example' });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(unauthorized).not.toHaveBeenCalled();
    expect(calls[0]?.headers.get('Authorization')).toBe(`Bearer ${FRESH}`);
  });

  it('a token with no exp (a PAT) is sent as is', async () => {
    const { session: apiSession, refresh } = session('kn_pat_opaque');
    const { fetch, calls } = fakeFetch(() => text(200));
    await client(fetch, apiSession).moduleRoute({ method: 'GET', path: '/acme/modules/acc-example' });
    expect(refresh).not.toHaveBeenCalled();
    expect(calls[0]?.headers.get('Authorization')).toBe('Bearer kn_pat_opaque');
  });

  it.each([
    ['no session', null],
    ['no token', session(null).session],
    ['an empty token', session('').session],
    ['a refresh that cannot run', session(EXPIRED, false).session],
    ['a refresh that fails', session(EXPIRED, 'reject').session],
  ])('%s sends nothing: session-ended, and the session is not ended', async (_name, apiSession) => {
    const { fetch, calls } = fakeFetch(() => text(200));
    const unauthorized = apiSession === null ? null : vi.spyOn(apiSession, 'unauthorized');
    await expect(
      client(fetch, apiSession).moduleRoute({ method: 'GET', path: '/acme/modules/acc-example' }),
    ).rejects.toMatchObject({ kind: 'session-ended' });
    expect(calls).toHaveLength(0);
    expect(unauthorized?.mock.calls.length ?? 0).toBe(0);
  });

  it('reads exp from a JWT, and nothing from anything else', () => {
    expect(tokenExpiry(jwt(100))).toBe(100_000);
    expect(tokenExpiry('opaque')).toBeNull();
    expect(tokenExpiry('a.!!!.c')).toBeNull();
    expect(tokenExpiry(`a.${base64url('{"exp":"soon"}')}.c`)).toBeNull();
    expect(tokenExpiry(`a.${base64url('not json')}.c`)).toBeNull();
  });
});

describe('no retry', () => {
  it.each(['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const)('a %s answered 503 is returned once', async (method) => {
    const { fetch, calls } = fakeFetch(() => text(503, '', { 'Retry-After': '1' }));
    const answer = await client(fetch).moduleRoute({ method, path: '/acme/modules/acc-example/x' });
    expect(answer.status).toBe(503);
    expect(calls).toHaveLength(1);
  });

  it('a write that fails to reach the server is reported once, as network', async () => {
    const { fetch, calls } = fakeFetch(() => {
      throw new TypeError('Failed to fetch');
    });
    await expect(
      client(fetch).moduleRoute({ method: 'POST', path: '/acme/modules/acc-example/x', body: 'x' }),
    ).rejects.toMatchObject({ kind: 'network' });
    expect(calls).toHaveLength(1);
  });
});

describe('timeout, limits and streams', () => {
  it("keeps the client's timeout: a slow answer is a timeout, once", async () => {
    vi.useFakeTimers();
    try {
      const { fetch, calls } = fakeFetch(
        (call) =>
          new Promise<Response>((_resolve, reject) => {
            call.init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
          }),
      );
      const pending = client(fetch, session().session, 250)
        .moduleRoute({ method: 'GET', path: '/acme/modules/acc-example' })
        .catch((e: unknown) => e);
      await vi.advanceTimersByTimeAsync(250);
      expect(await pending).toMatchObject({ kind: 'timeout' });
      expect(calls).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("the caller's abort passes through", async () => {
    const controller = new AbortController();
    const { fetch } = fakeFetch(
      (call) =>
        new Promise<Response>((_resolve, reject) => {
          call.init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
        }),
    );
    const pending = client(fetch).moduleRoute({
      method: 'GET',
      path: '/acme/modules/acc-example',
      signal: controller.signal,
    });
    controller.abort(new Error('cancelled'));
    await expect(pending).rejects.toThrow('cancelled');
  });

  it('an answer body over the limit is aborted: too-large', async () => {
    const { fetch } = fakeFetch(
      () => text(200, 'x'.repeat(11)),
      () => text(200, 'x'.repeat(11), { 'Content-Length': '11' }),
    );
    const api = client(fetch);
    const request = { method: 'GET' as const, path: '/acme/modules/acc-example', maxBodyBytes: 10 };
    await expect(api.moduleRoute(request)).rejects.toMatchObject({ kind: 'too-large' });
    await expect(api.moduleRoute(request)).rejects.toMatchObject({ kind: 'too-large' });
    const exact = await client(fakeFetch(() => text(200, 'x'.repeat(10))).fetch).moduleRoute(request);
    expect(exact.body.byteLength).toBe(10);
  });

  it('an event stream is aborted: unsupported', async () => {
    const { fetch } = fakeFetch(() => text(200, 'data: 1\n\n', { 'Content-Type': 'text/event-stream; charset=utf-8' }));
    await expect(
      client(fetch).moduleRoute({ method: 'GET', path: '/acme/modules/acc-example/live' }),
    ).rejects.toMatchObject({ kind: 'unsupported' });
  });
});
