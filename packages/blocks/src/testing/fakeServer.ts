/**
 * An in-memory record API for the blocks' tests and stories: the real `createApiClient` over a
 * fake `fetch` that answers spec p1/08's routes (list grammar, `ETag` / `If-Match`, the
 * confirmation flow) and spec p1/11's schema and `field-types` reads. Not a public API.
 */
import { type ApiClient, type CollectionSchema, createApiClient, type RecordResource } from '@kn/sdk';

export const FAKE_SLUG = 'example';

export interface FakeRequest {
  readonly method: string;
  readonly url: URL;
  /** The path after `/{slug}`, without the query. */
  readonly path: string;
  readonly headers: Headers;
  readonly body: unknown;
}

export type Intercept = (request: FakeRequest) => Response | Promise<Response> | undefined;

export interface FakeFieldType {
  readonly key: string;
  readonly displayName: string;
  readonly renderer: string;
  readonly formatter?: string;
  readonly companions?: ReadonlyArray<{ readonly suffix: string; readonly displayName: string }>;
}

export interface FakeServerOptions {
  readonly collections: ReadonlyArray<{
    readonly schema: CollectionSchema;
    readonly records?: readonly RecordResource[];
  }>;
  readonly fieldTypes: readonly FakeFieldType[];
  /** The server's `query.page-size.default`. */
  readonly pageSize?: number;
  /** Answers before the routes; `undefined` falls through. */
  readonly intercept?: Intercept;
  /** Deleting one of these ids first answers `409` `CONFIRMATION_REQUIRED` with this many records. */
  readonly cascades?: Readonly<Record<string, number>>;
  /** Never answer (a loading state). */
  readonly hang?: boolean;
}

export interface FakeServer {
  readonly client: ApiClient;
  readonly requests: FakeRequest[];
  records(collection: string): readonly RecordResource[];
  /** Changes a record as another user would: it gets a new `ETag`. */
  touch(collection: string, id: string, attributes: Readonly<Record<string, unknown>>): void;
}

interface Store {
  readonly schema: CollectionSchema;
  records: RecordResource[];
}

const BASE_TIME = Date.UTC(2026, 0, 15, 9, 0, 0);

export function jsonResponse(status: number, body: unknown, headers: Readonly<Record<string, string>> = {}): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/vnd.api+json', ...headers },
  });
}

export function errorResponse(
  status: number,
  code: string,
  detail: string,
  extra: Readonly<Record<string, unknown>> = {},
  requestId = 'req-fake',
): Response {
  return jsonResponse(
    status,
    { errors: [{ status: String(status), code, title: code, detail, meta: { requestId }, ...extra }] },
    { 'X-Request-Id': requestId },
  );
}

function compare(a: unknown, b: unknown): number {
  if (a === b) {
    return 0;
  }
  if (a === null || a === undefined) {
    return 1;
  }
  if (b === null || b === undefined) {
    return -1;
  }
  if (typeof a === 'number' && typeof b === 'number') {
    return a - b;
  }
  return String(a).localeCompare(String(b));
}

function matches(value: unknown, op: string, wanted: string): boolean {
  const text = value === null || value === undefined ? null : String(value);
  switch (op) {
    case 'eq':
      return text === wanted;
    case 'neq':
      return text !== null && text !== wanted;
    case 'ieq':
      return text !== null && text.toLowerCase() === wanted.toLowerCase();
    case 'contains':
      return text?.includes(wanted) === true;
    case 'icontains':
      return text?.toLowerCase().includes(wanted.toLowerCase()) === true;
    case 'in':
      return text !== null && wanted.split(',').includes(text);
    case 'isnull':
      return (text === null) === (wanted === 'true');
    case 'gt':
      return compare(value, Number.isNaN(Number(wanted)) ? wanted : Number(wanted)) > 0;
    case 'lt':
      return compare(value, Number.isNaN(Number(wanted)) ? wanted : Number(wanted)) < 0;
    default:
      return true;
  }
}

export function createFakeServer(options: FakeServerOptions): FakeServer {
  const stores = new Map<string, Store>(
    options.collections.map(({ schema, records = [] }) => [schema.name, { schema, records: [...records] }]),
  );
  const versions = new Map<string, number>();
  const requests: FakeRequest[] = [];
  let clock = 0;
  let created = 0;
  let requestCount = 0;
  const pageSize = options.pageSize ?? 20;

  const etag = (id: string): string => `"${id}-v${versions.get(id) ?? 1}"`;
  const now = (): string => {
    clock += 1;
    return new Date(BASE_TIME + clock * 60_000).toISOString();
  };

  function touch(collection: string, id: string, attributes: Readonly<Record<string, unknown>>): void {
    const store = stores.get(collection);
    const index = store?.records.findIndex((record) => record.id === id) ?? -1;
    const record = store?.records[index];
    if (store === undefined || record === undefined) {
      throw new Error(`no record ${collection}/${id}`);
    }
    store.records[index] = { ...record, attributes: { ...record.attributes, ...attributes, updatedAt: now() } };
    versions.set(id, (versions.get(id) ?? 1) + 1);
  }

  function list(store: Store, url: URL): Response {
    let rows = [...store.records];
    for (const [key, wanted] of url.searchParams) {
      const filter = /^filter\[([^\]]+)\]\[([^\]]+)\]$/.exec(key);
      if (filter !== null) {
        const [, field = '', op = ''] = filter;
        rows = rows.filter((row) => matches(field === 'id' ? row.id : row.attributes[field], op, wanted));
      }
    }
    const sort = url.searchParams.get('sort');
    if (sort !== null) {
      const desc = sort.startsWith('-');
      const field = desc ? sort.slice(1) : sort;
      rows.sort((a, b) => {
        const order = compare(field === 'id' ? a.id : a.attributes[field], field === 'id' ? b.id : b.attributes[field]);
        return desc ? -order : order;
      });
    }
    const size = Number(url.searchParams.get('page[size]') ?? pageSize);
    const number = Number(url.searchParams.get('page[number]') ?? 1);
    const totalPages = Math.ceil(rows.length / size);
    const meta = { totalCount: rows.length, currentPage: number, pageSize: size, totalPages };
    const link = (page: number): string => {
      const next = new URLSearchParams(url.searchParams);
      next.set('page[number]', String(page));
      next.set('page[size]', String(size));
      return `/api/${store.schema.name}?${next.toString()}`;
    };
    return jsonResponse(200, {
      data: rows.slice((number - 1) * size, number * size),
      meta,
      metadata: meta,
      links: {
        self: link(number),
        prev: number > 1 ? link(number - 1) : null,
        next: number < totalPages ? link(number + 1) : null,
      },
    });
  }

  function validate(store: Store, attributes: Readonly<Record<string, unknown>>, creating: boolean): Response | null {
    const missing = store.schema.fields.filter(
      (field) =>
        field.required &&
        !field.systemMaintained &&
        (creating || field.name in attributes) &&
        (attributes[field.name] === null || attributes[field.name] === undefined || attributes[field.name] === ''),
    );
    if (missing.length === 0) {
      return null;
    }
    return jsonResponse(400, {
      errors: missing.map((field) => ({
        status: '400',
        code: 'required',
        title: 'Validation Error',
        detail: 'must not be blank',
        source: { pointer: `/data/attributes/${field.name}` },
        meta: { requestId: 'req-fake' },
      })),
    });
  }

  function route(request: FakeRequest): Response {
    const { method, path, url } = request;
    if (method === 'GET' && path === '/api/field-types') {
      const data = options.fieldTypes.map((type) => ({
        type: 'field-types',
        id: type.key,
        attributes: { ...type, active: true },
      }));
      const meta = { totalCount: data.length, currentPage: 1, pageSize: data.length, totalPages: 1 };
      return jsonResponse(200, { data, meta, metadata: meta, links: { self: path, prev: null, next: null } });
    }
    const schemaPath = /^\/api\/collections\/([^/]+)\/schema$/.exec(path);
    if (schemaPath !== null) {
      const store = stores.get(decodeURIComponent(schemaPath[1] ?? ''));
      return store === undefined
        ? errorResponse(404, 'NOT_FOUND', 'Collection not found')
        : jsonResponse(200, store.schema);
    }
    const recordPath = /^\/api\/([^/]+)(?:\/([^/]+))?$/.exec(path);
    const store = stores.get(recordPath?.[1] ?? '');
    if (recordPath === null || store === undefined) {
      return errorResponse(404, 'NOT_FOUND', 'Collection not found');
    }
    const id = recordPath[2] === undefined ? undefined : decodeURIComponent(recordPath[2]);
    if (id === undefined) {
      if (method === 'GET') {
        return list(store, url);
      }
      if (method === 'POST') {
        const attributes = ((request.body as { data?: { attributes?: Record<string, unknown> } })?.data?.attributes ??
          {}) as Record<string, unknown>;
        const invalid = validate(store, attributes, true);
        if (invalid !== null) {
          return invalid;
        }
        created += 1;
        const at = now();
        const record: RecordResource = {
          type: store.schema.name,
          id: `00000000-0000-7000-8000-${String(created).padStart(12, '0')}`,
          attributes: { ...attributes, createdAt: at, createdBy: null, updatedAt: at, updatedBy: null },
        };
        store.records.push(record);
        return jsonResponse(201, { data: record }, { ETag: etag(record.id) });
      }
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed');
    }
    const index = store.records.findIndex((record) => record.id === id);
    const record = store.records[index];
    if (record === undefined) {
      return errorResponse(404, 'NOT_FOUND', `Record '${id}' not found in collection '${store.schema.name}'`);
    }
    const ifMatch = request.headers.get('If-Match');
    if (method !== 'GET' && ifMatch !== null && ifMatch !== etag(id)) {
      return errorResponse(409, 'STALE_WRITE', 'The record was changed by someone else');
    }
    switch (method) {
      case 'GET':
        return jsonResponse(200, { data: record }, { ETag: etag(id) });
      case 'PATCH': {
        const attributes = ((request.body as { data?: { attributes?: Record<string, unknown> } })?.data?.attributes ??
          {}) as Record<string, unknown>;
        const invalid = validate(store, attributes, false);
        if (invalid !== null) {
          return invalid;
        }
        touch(store.schema.name, id, attributes);
        return jsonResponse(200, { data: store.records[index] }, { ETag: etag(id) });
      }
      case 'DELETE': {
        const count = options.cascades?.[id];
        if (count !== undefined && url.searchParams.get('force') !== 'true') {
          return errorResponse(409, 'CONFIRMATION_REQUIRED', 'This delete removes other records', {
            meta: { requestId: 'req-fake', records: count },
          });
        }
        store.records.splice(index, 1);
        return new Response(null, { status: 204 });
      }
      default:
        return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed');
    }
  }

  async function fakeFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const url = new URL(String(input));
    const prefix = `/${FAKE_SLUG}`;
    const text = typeof init?.body === 'string' ? init.body : null;
    const request: FakeRequest = {
      method: init?.method ?? 'GET',
      url,
      path: url.pathname.startsWith(prefix) ? url.pathname.slice(prefix.length) : url.pathname,
      headers: new Headers(init?.headers),
      body: text === null ? undefined : (JSON.parse(text) as unknown),
    };
    requests.push(request);
    if (options.hang === true) {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
      });
    }
    requestCount += 1;
    const answer = (await options.intercept?.(request)) ?? route(request);
    if (!answer.headers.has('X-Request-Id')) {
      answer.headers.set('X-Request-Id', `req-${requestCount}`);
    }
    return answer;
  }

  return {
    client: createApiClient({
      slug: FAKE_SLUG,
      origin: globalThis.location.origin,
      timeoutMs: () => 30_000,
      fetch: fakeFetch,
      // Retried reads (503, timeouts) run at once.
      sleep: () => Promise.resolve(),
    }),
    requests,
    records: (collection) => stores.get(collection)?.records ?? [],
    touch,
  };
}
