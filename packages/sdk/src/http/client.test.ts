import { describe, expect, it, vi } from 'vitest';
import { type ApiSession, createApiClient } from './client.ts';
import { ApiError } from './errors.ts';
import { tokenSession } from './session.ts';

const ORIGIN = 'https://app.example.com';

interface Call {
  url: string;
  init: RequestInit;
  headers: Headers;
}

type Responder = (call: Call) => Response | Promise<Response>;

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/vnd.api+json', ...headers },
  });
}

function errorBody(status: number, code: string, extra: Record<string, unknown> = {}) {
  return {
    errors: [
      { status: String(status), code, title: 'T', detail: `${code} detail`, meta: { requestId: 'rid-body' }, ...extra },
    ],
  };
}

function fakeFetch(...responders: Responder[]) {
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

function session(
  overrides: Partial<ApiSession> = {},
): ApiSession & { refresh: ReturnType<typeof vi.fn>; unauthorized: ReturnType<typeof vi.fn> } {
  let token = 'token-1';
  return {
    accessToken: () => token,
    refresh: vi.fn(async () => {
      token = 'token-2';
      return true;
    }),
    unauthorized: vi.fn(),
    ...overrides,
  } as ApiSession & { refresh: ReturnType<typeof vi.fn>; unauthorized: ReturnType<typeof vi.fn> };
}

const noSleep = vi.fn(async () => {});

function client(fetchFn: typeof fetch, extra: Partial<Parameters<typeof createApiClient>[0]> = {}) {
  return createApiClient({
    slug: 'acme',
    origin: ORIGIN,
    timeoutMs: () => 1000,
    fetch: fetchFn,
    sleep: noSleep,
    random: () => 0.5,
    ...extra,
  });
}

describe('destination rule', () => {
  it('adds the workspace prefix and stays on the app origin', async () => {
    const { fetch, calls } = fakeFetch(() => json(200, { data: [] }));
    await client(fetch).get('/api/accounts', { query: { 'filter[name][eq]': 'x', 'page[size]': 5 } });
    expect(calls[0]?.url).toBe(`${ORIGIN}/acme/api/accounts?filter%5Bname%5D%5Beq%5D=x&page%5Bsize%5D=5`);
  });

  it.each([
    ['https://evil.example.com/api/x'],
    ['//evil.example.com/api/x'],
    ['/other/api/x'],
    ['/acme/api/x'],
    ['/apix'],
    ['/api'],
    ['api/x'],
    ['/api/../other/api/x'],
    ['/api/%2e%2e/x'],
    ['/api/x/./y'],
    ['/api//x'],
    ['/api\\x'],
    ['/api/x?y=1'],
    ['/api/x#y'],
    ['/api/x y'],
  ])('refuses %s before fetch', async (path) => {
    const { fetch, calls } = fakeFetch(() => json(200, { meta: {} }));
    const error = await client(fetch)
      .get(path as `/api/${string}`)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).kind).toBe('refused');
    expect(calls).toHaveLength(0);
  });

  it('refuses a write to a path outside /api/ before fetch', async () => {
    const { fetch, calls } = fakeFetch(() => json(200, { meta: {} }));
    await expect(client(fetch).post('/other' as `/api/${string}`, {})).rejects.toMatchObject({ kind: 'refused' });
    expect(calls).toHaveLength(0);
  });

  it('follows a path-absolute link under the workspace API, with its query', async () => {
    const { fetch, calls } = fakeFetch(() => json(200, { data: [] }));
    const api = client(fetch);
    await api.getLink('/acme/api/accounts?page%5Bnumber%5D=2&page%5Bsize%5D=5');
    await api.getLink('/acme/api/accounts?page[number]=3');
    await api.getLink(`${ORIGIN}/acme/api/accounts?page[number]=4`);
    expect(calls.map((c) => c.url)).toEqual([
      `${ORIGIN}/acme/api/accounts?page%5Bnumber%5D=2&page%5Bsize%5D=5`,
      `${ORIGIN}/acme/api/accounts?page[number]=3`,
      `${ORIGIN}/acme/api/accounts?page[number]=4`,
    ]);
  });

  it.each([
    ['https://evil.example.com/api/accounts'],
    ['//evil.example.com/api/accounts'],
    ['https://user:pw@app.example.com/api/accounts'],
    ['http://app.example.com/api/accounts'],
    ['/other/api/accounts'],
    ['/api/accounts'],
    ['acme/api/accounts'],
    ['./acme/api/accounts'],
    [`${ORIGIN}/api/accounts`],
    ['/acme/accounts'],
    ['/ui/shell/config.json'],
    ['/acme/api/../../other/api/x'],
    ['/acme/api/%2E%2E/x'],
    ['/acme/api/accounts#x'],
    ['javascript:alert(1)'],
    [''],
    [42],
    [null],
  ])('refuses the link %s before fetch', async (link) => {
    const { fetch, calls } = fakeFetch(() => json(200, { meta: {} }));
    await expect(client(fetch).getLink(link as string)).rejects.toMatchObject({ kind: 'refused' });
    expect(calls).toHaveLength(0);
  });

  it('refuses to build a client for a value that is not a slug', () => {
    const { fetch } = fakeFetch(() => json(200, { meta: {} }));
    expect(() => client(fetch, { slug: '../x' })).toThrow(TypeError);
    expect(() => client(fetch, { slug: 'A' })).toThrow(TypeError);
  });
});

describe('headers', () => {
  it('sends Authorization only with a session that has a token', async () => {
    const { fetch, calls } = fakeFetch(() => json(200, { meta: {} }));
    await client(fetch).get('/api/tenants');
    await client(fetch, { session: session() }).get('/api/me');
    await client(fetch, { session: session({ accessToken: () => undefined }) }).get('/api/me');
    expect(calls[0]?.headers.has('Authorization')).toBe(false);
    expect(calls[1]?.headers.get('Authorization')).toBe('Bearer token-1');
    expect(calls[2]?.headers.has('Authorization')).toBe(false);
  });

  it('asks for JSON:API, sends JSON:API bodies, omits credentials and never follows redirects', async () => {
    const { fetch, calls } = fakeFetch(() => json(201, { data: { id: '1' } }));
    await client(fetch).post('/api/accounts', { data: { type: 'accounts', attributes: { name: 'A' } } });
    const call = calls[0];
    expect(call?.headers.get('Accept')).toBe('application/vnd.api+json');
    expect(call?.headers.get('Content-Type')).toBe('application/vnd.api+json');
    expect(call?.init.body).toBe('{"data":{"type":"accounts","attributes":{"name":"A"}}}');
    expect(call?.init.credentials).toBe('omit');
    expect(call?.init.redirect).toBe('error');
    expect(call?.init.method).toBe('POST');
  });

  it('reads the ETag and sends If-Match on writes', async () => {
    const { fetch, calls } = fakeFetch(
      () => json(200, { data: { id: '1' } }, { ETag: '"v3"' }),
      () => json(200, { data: { id: '1' } }, { ETag: '"v4"' }),
      () => new Response(null, { status: 204 }),
    );
    const api = client(fetch);
    const read = await api.get('/api/accounts/1');
    expect(read.etag).toBe('"v3"');
    const written = await api.patch('/api/accounts/1', { data: {} }, { ifMatch: read.etag ?? '' });
    expect(calls[1]?.headers.get('If-Match')).toBe('"v3"');
    expect(written.etag).toBe('"v4"');
    const deleted = await api.delete('/api/accounts/1', { ifMatch: '"v4"', query: { confirmDestructive: 'true' } });
    expect(calls[2]?.headers.get('If-Match')).toBe('"v4"');
    expect(calls[2]?.url).toBe(`${ORIGIN}/acme/api/accounts/1?confirmDestructive=true`);
    expect(deleted.status).toBe(204);
    expect(deleted.data).toBeUndefined();
  });

  it('returns the request id', async () => {
    const { fetch } = fakeFetch(() => json(200, { meta: {} }, { 'X-Request-Id': 'rid-1' }));
    expect((await client(fetch).get('/api/tenants')).requestId).toBe('rid-1');
  });
});

describe('401', () => {
  it('before a session: no handler, the 401 is thrown as is', async () => {
    const { fetch, calls } = fakeFetch(() => json(401, errorBody(401, 'UNAUTHORIZED')));
    await expect(client(fetch).get('/api/tenants')).rejects.toMatchObject({ status: 401, code: 'UNAUTHORIZED' });
    expect(calls).toHaveLength(1);
  });

  it('with a session: one refresh, then the request once more with the new token', async () => {
    const s = session();
    const { fetch, calls } = fakeFetch(
      () => json(401, errorBody(401, 'UNAUTHORIZED')),
      () => json(200, { meta: { ok: true } }),
    );
    const response = await client(fetch, { session: s }).get('/api/me');
    expect(response.data).toEqual({ meta: { ok: true } });
    expect(s.refresh).toHaveBeenCalledOnce();
    expect(s.unauthorized).not.toHaveBeenCalled();
    expect(calls.map((c) => c.headers.get('Authorization'))).toEqual(['Bearer token-1', 'Bearer token-2']);
  });

  it('retries a write once after the refresh', async () => {
    const s = session();
    const { fetch, calls } = fakeFetch(
      () => json(401, errorBody(401, 'UNAUTHORIZED')),
      () => json(201, { data: {} }),
    );
    await client(fetch, { session: s }).post('/api/accounts', { data: {} });
    expect(calls).toHaveLength(2);
    expect(calls[1]?.init.body).toBe('{"data":{}}');
  });

  it('a second 401 calls unauthorized() once and throws', async () => {
    const s = session();
    const { fetch, calls } = fakeFetch(() => json(401, errorBody(401, 'UNAUTHORIZED')));
    await expect(client(fetch, { session: s }).get('/api/me')).rejects.toMatchObject({ status: 401 });
    expect(calls).toHaveLength(2);
    expect(s.refresh).toHaveBeenCalledOnce();
    expect(s.unauthorized).toHaveBeenCalledOnce();
  });

  it('a refresh that cannot run calls unauthorized() without resending', async () => {
    const s = session({ refresh: vi.fn(async () => false) });
    const { fetch, calls } = fakeFetch(() => json(401, errorBody(401, 'UNAUTHORIZED')));
    await expect(client(fetch, { session: s }).patch('/api/accounts/1', {})).rejects.toMatchObject({ status: 401 });
    expect(calls).toHaveLength(1);
    expect(s.unauthorized).toHaveBeenCalledOnce();
  });

  it('a refresh that fails transiently keeps the session and rethrows the 401', async () => {
    const s = session({ refresh: vi.fn(async () => Promise.reject(new Error('offline'))) });
    const { fetch, calls } = fakeFetch(() => json(401, errorBody(401, 'UNAUTHORIZED')));
    await expect(client(fetch, { session: s }).get('/api/me')).rejects.toMatchObject({ status: 401 });
    expect(calls).toHaveLength(1);
    expect(s.unauthorized).not.toHaveBeenCalled();
  });
});

describe('retries', () => {
  it('a read retries 503 at most 3 times with exponential backoff', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const { fetch, calls } = fakeFetch(() => json(503, errorBody(503, 'DATABASE_BUSY')));
    await expect(client(fetch, { sleep }).get('/api/accounts')).rejects.toMatchObject({ status: 503 });
    expect(calls).toHaveLength(4);
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([375, 750, 1500]);
  });

  it('honors Retry-After, capped at 10 s', async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const { fetch } = fakeFetch(
      () => json(503, errorBody(503, 'QUERY_TIMEOUT'), { 'Retry-After': '2' }),
      () => json(503, errorBody(503, 'QUERY_TIMEOUT'), { 'Retry-After': '120' }),
      () => json(200, { meta: { ok: 1 } }),
    );
    await client(fetch, { sleep }).get('/api/accounts');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([2000, 10_000]);
  });

  it('retries a network failure and then succeeds', async () => {
    const { fetch, calls } = fakeFetch(
      () => {
        throw new TypeError('Failed to fetch');
      },
      () => json(200, { meta: { ok: 1 } }),
    );
    const response = await client(fetch).get('/api/accounts');
    expect(response.data).toEqual({ meta: { ok: 1 } });
    expect(calls).toHaveLength(2);
  });

  it('never retries a 4xx', async () => {
    for (const status of [400, 403, 404, 409, 422]) {
      const { fetch, calls } = fakeFetch(() => json(status, errorBody(status, 'X')));
      await expect(client(fetch).get('/api/accounts')).rejects.toMatchObject({ status });
      expect(calls).toHaveLength(1);
    }
  });

  it('never retries a write on 503, a timeout or a network failure', async () => {
    const { fetch, calls } = fakeFetch(() => json(503, errorBody(503, 'DATABASE_BUSY')));
    await expect(client(fetch).post('/api/accounts', {})).rejects.toMatchObject({ status: 503 });
    expect(calls).toHaveLength(1);
    const network = fakeFetch(() => {
      throw new TypeError('Failed to fetch');
    });
    await expect(client(network.fetch).delete('/api/accounts/1')).rejects.toMatchObject({ kind: 'network' });
    expect(network.calls).toHaveLength(1);
  });
});

function hangingFetch() {
  const calls: Call[] = [];
  const fn = vi.fn(
    (input: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        calls.push({ url: String(input), init: init ?? {}, headers: new Headers(init?.headers) });
        init?.signal?.addEventListener('abort', () =>
          reject(init.signal?.reason ?? new DOMException('aborted', 'AbortError')),
        );
      }),
  );
  return { fetch: fn as unknown as typeof fetch, calls };
}

describe('timeout', () => {
  it('every call has a timeout; a read that times out is retried, then reported as a timeout', async () => {
    const { fetch, calls } = hangingFetch();
    await expect(client(fetch, { timeoutMs: () => 5 }).get('/api/accounts')).rejects.toMatchObject({ kind: 'timeout' });
    expect(calls).toHaveLength(4);
  });

  it('a write that times out is reported once', async () => {
    const { fetch, calls } = hangingFetch();
    await expect(client(fetch, { timeoutMs: () => 5 }).post('/api/accounts', {})).rejects.toMatchObject({
      kind: 'timeout',
    });
    expect(calls).toHaveLength(1);
  });

  it("is combined with the caller's signal: the caller's abort passes through and is not retried", async () => {
    const { fetch, calls } = hangingFetch();
    const controller = new AbortController();
    const pending = client(fetch, { timeoutMs: () => 60_000 }).get('/api/accounts', { signal: controller.signal });
    controller.abort(new DOMException('gone', 'AbortError'));
    const error = await pending.catch((e: unknown) => e);
    expect(error).not.toBeInstanceOf(ApiError);
    expect((error as DOMException).name).toBe('AbortError');
    expect(calls).toHaveLength(1);
  });

  it('the default wait between retries is a real timer that the caller can abort', async () => {
    const { fetch, calls } = fakeFetch(
      () => json(503, errorBody(503, 'DATABASE_BUSY'), { 'Retry-After': '0' }),
      () => json(200, { meta: { ok: 1 } }),
    );
    const api = createApiClient({ slug: 'acme', origin: ORIGIN, timeoutMs: () => 1000, fetch });
    expect((await api.get('/api/accounts')).data).toEqual({ meta: { ok: 1 } });
    expect(calls).toHaveLength(2);

    const busy = fakeFetch(() => json(503, errorBody(503, 'DATABASE_BUSY'), { 'Retry-After': '5' }));
    const controller = new AbortController();
    const slow = createApiClient({ slug: 'acme', origin: ORIGIN, timeoutMs: () => 1000, fetch: busy.fetch });
    const pending = slow.get('/api/accounts', { signal: controller.signal });
    await vi.waitFor(() => expect(busy.calls).toHaveLength(1));
    controller.abort(new DOMException('gone', 'AbortError'));
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(busy.calls).toHaveLength(1);
  });

  it('a signal that is already aborted sends nothing', async () => {
    const { fetch, calls } = fakeFetch(() => json(200, { meta: {} }));
    const controller = new AbortController();
    controller.abort(new DOMException('gone', 'AbortError'));
    await expect(client(fetch).get('/api/accounts', { signal: controller.signal })).rejects.toMatchObject({
      name: 'AbortError',
    });
    expect(calls).toHaveLength(0);
  });

  it('reads the timeout for every call', async () => {
    let ms = 5;
    const timeoutMs = vi.fn(() => ms);
    const { fetch } = fakeFetch(() => json(200, { meta: {} }));
    const api = client(fetch, { timeoutMs });
    await api.get('/api/a');
    ms = 10;
    await api.get('/api/b');
    expect(timeoutMs).toHaveBeenCalledTimes(2);
  });
});

describe('error envelope', () => {
  it('parses the JSON:API errors and the request id', async () => {
    const body = {
      errors: [
        {
          status: '400',
          code: 'nullable',
          title: 'Validation Error',
          detail: 'Name is required',
          source: { pointer: '/data/attributes/name' },
          meta: { requestId: 'rid-b' },
        },
        {
          status: '400',
          code: 'maxLength',
          title: 'Validation Error',
          detail: 'Too long',
          source: { pointer: '/data/attributes/code' },
          meta: { requestId: 'rid-b' },
        },
      ],
    };
    const { fetch } = fakeFetch(() => json(400, body, { 'X-Request-Id': 'rid-h' }));
    const error = (await client(fetch)
      .post('/api/accounts', {})
      .catch((e: unknown) => e)) as ApiError;
    expect(error).toBeInstanceOf(ApiError);
    expect(error.kind).toBe('http');
    expect(error.status).toBe(400);
    expect(error.code).toBe('nullable');
    expect(error.detail).toBe('Name is required');
    expect(error.errors).toHaveLength(2);
    expect(error.requestId).toBe('rid-h');
  });

  it("takes the request id from the body's meta when the header is missing", async () => {
    const { fetch } = fakeFetch(() => json(404, errorBody(404, 'NOT_FOUND')));
    const error = (await client(fetch)
      .get('/api/accounts/1')
      .catch((e: unknown) => e)) as ApiError;
    expect(error.requestId).toBe('rid-body');
  });

  it('an error answer that is not JSON keeps the status and has no errors', async () => {
    const { fetch } = fakeFetch(
      () => new Response('<html>bad gateway</html>', { status: 502, headers: { 'Content-Type': 'text/html' } }),
    );
    const error = (await client(fetch)
      .get('/api/accounts')
      .catch((e: unknown) => e)) as ApiError;
    expect(error.status).toBe(502);
    expect(error.errors).toEqual([]);
  });

  it('a 2xx that is not JSON is an error, never data', async () => {
    const { fetch } = fakeFetch(
      () => new Response('<!doctype html>', { status: 200, headers: { 'Content-Type': 'text/html' } }),
    );
    await expect(client(fetch).get('/api/accounts')).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
  });

  it('a 2xx in plain application/json is an error, never data (spec p2/40 rule 1)', async () => {
    const { fetch } = fakeFetch(
      () => new Response('{"data":[]}', { status: 200, headers: { 'Content-Type': 'application/json' } }),
    );
    await expect(client(fetch).get('/api/accounts')).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
  });

  it('an error in plain application/json keeps only its status', async () => {
    const { fetch } = fakeFetch(
      () =>
        new Response(JSON.stringify({ errors: [{ status: '502', code: 'UPSTREAM_UNAVAILABLE' }] }), {
          status: 502,
          headers: { 'Content-Type': 'application/json' },
        }),
    );
    await expect(client(fetch).get('/api/accounts')).rejects.toMatchObject({ status: 502, errors: [] });
  });

  it('reads source.header of a 406 or 415', async () => {
    const { fetch } = fakeFetch(() =>
      json(415, {
        errors: [{ status: '415', code: 'UNSUPPORTED_MEDIA_TYPE', source: { header: 'Content-Type' } }],
      }),
    );
    const error = (await client(fetch)
      .post('/api/accounts', { data: { type: 'accounts', attributes: {} } })
      .catch((e: unknown) => e)) as ApiError;
    expect(error.errors[0]?.source?.header).toBe('Content-Type');
  });

  it('has no PUT: an update is PATCH', () => {
    const { fetch } = fakeFetch(() => json(200, { meta: {} }));
    expect('put' in client(fetch)).toBe(false);
  });

  it('returns the Location of a 201', async () => {
    const { fetch } = fakeFetch(() =>
      json(201, { data: { type: 'accounts', id: '1' } }, { Location: '/acme/api/accounts/1' }),
    );
    const created = await client(fetch).post('/api/accounts', { data: { type: 'accounts', attributes: {} } });
    expect(created.location).toBe('/acme/api/accounts/1');
  });
});

describe('typed SDK HTTP contract', () => {
  it.each([[], null, {}, { errors: [] }, { data: [], errors: [] }, { message: 'proxy' }])(
    'refuses a JSON:API media type carrying an invalid success document: %j',
    async (body) => {
      const { fetch } = fakeFetch(() => json(200, body));
      await expect(client(fetch).get('/api/accounts')).rejects.toMatchObject({
        kind: 'http',
        code: 'INVALID_RESPONSE',
      });
    },
  );

  it('accepts data and meta documents with case-insensitive parameterized media types', async () => {
    const { fetch } = fakeFetch(() =>
      json(200, { meta: { count: 0 } }, { 'Content-Type': 'Application/Vnd.Api+Json; charset=utf-8' }),
    );
    expect((await client(fetch).get('/api/accounts')).data).toEqual({ meta: { count: 0 } });
  });

  it.each([
    'http://remote.example',
    'ftp://localhost',
    'file:///tmp/api',
    'http://localhost.evil.example',
    'https://user:password@remote.example',
  ])('refuses unsafe origins before fetch: %s', (origin) => {
    const fetch = vi.fn();
    expect(() => createApiClient({ origin, slug: 'acme', timeoutMs: () => 1000, fetch })).toThrow(TypeError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    'https://remote.example',
    'http://localhost:8080',
    'http://dev.localhost:8080',
    'http://127.0.0.1:8080',
    'http://[::1]:8080',
  ])('allows HTTPS or a loopback origin: %s', (origin) => {
    expect(() => createApiClient({ origin, slug: 'acme', timeoutMs: () => 1000 })).not.toThrow();
  });

  it('a fixed PAT session surfaces a 401 without another request or leaking its token', async () => {
    const unauthorized = vi.fn();
    const token = 'test-only-fixed-token';
    const { fetch, calls } = fakeFetch(() => json(401, errorBody(401, 'UNAUTHORIZED')));
    const error = await client(fetch, { session: tokenSession(token, unauthorized) })
      .get('/api/me')
      .catch((value: unknown) => value);
    expect(error).toBeInstanceOf(ApiError);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.headers.get('Authorization')).toBe(`Bearer ${token}`);
    expect(unauthorized).toHaveBeenCalledOnce();
    expect(String(error)).not.toContain(token);
    expect(JSON.stringify(error)).not.toContain(token);
    const fixed = tokenSession(token);
    expect(fixed.accessToken()).toBe(token);
    expect(await fixed.refresh()).toBe(false);
    expect(() => fixed.unauthorized()).not.toThrow();
  });
});
