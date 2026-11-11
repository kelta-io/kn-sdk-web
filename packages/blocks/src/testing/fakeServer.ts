/**
 * An in-memory record API for the blocks' tests and stories: the real `createApiClient` over a
 * fake `fetch` that answers spec p1/08's routes (list grammar, `ETag` / `If-Match`, the
 * confirmation flow) and spec p1/11's schema and `field-types` reads, in spec p2/40's shapes
 * (JSON:API 1.1: `415` on another body type, `409` on a wrong `data.type` or `data.id`,
 * references as relationships, `meta.page`, links with the slug, `collection-definitions`).
 * Not a public API.
 */
import {
  type ApiClient,
  type CollectionSchema,
  createApiClient,
  etagOf,
  fieldValue,
  JSON_API,
  type RecordResource,
} from '@kn/sdk';

export const FAKE_SLUG = 'example';

export interface FakeRequest {
  readonly method: string;
  readonly url: URL;
  /** The path after `/{slug}`, without the query. */
  readonly path: string;
  readonly headers: Headers;
  readonly body: unknown;
}

/** Answers a request, or `undefined` (now or once its promise settles) to let the routes answer. */
export type Intercept = (request: FakeRequest) => Response | Promise<Response | undefined> | undefined;

export interface FakeFieldType {
  readonly key: string;
  readonly displayName: string;
  readonly renderer: string;
  readonly formatter?: string;
  readonly storageType?: import('@kn/sdk').FieldTypesAttributes['storageType'];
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
  /** `list-views` rows (spec p2/28): shared at `/api/list-views`, the caller's at `/api/me/list-views`. */
  readonly listViews?: { readonly shared?: readonly RecordResource[]; readonly personal?: readonly RecordResource[] };
  /** The caller's own `setting-values` rows at `/api/me/setting-values`. */
  readonly ownSettings?: readonly RecordResource[];
  /** `_aggregate` answers `400` `AGGREGATE_TOO_LARGE`. */
  readonly aggregateTooLarge?: boolean;
}

export interface FakeServer {
  readonly client: ApiClient;
  readonly requests: FakeRequest[];
  records(collection: string): readonly RecordResource[];
  /** The `list-views` rows of a kind, as stored. */
  views(kind: 'shared' | 'personal'): readonly RecordResource[];
  /** The caller's own `setting-values` rows. */
  ownSettings(): readonly RecordResource[];
  /** Changes a record as another user would: it gets a new `ETag`. */
  touch(collection: string, id: string, attributes: Readonly<Record<string, unknown>>): void;
}

interface Store {
  readonly schema: CollectionSchema;
  records: RecordResource[];
}

const BASE_TIME = Date.UTC(2026, 0, 15, 9, 0, 0);

export function jsonResponse(status: number, body: unknown, headers: Readonly<Record<string, string>> = {}): Response {
  return new Response(
    body === undefined ? null : JSON.stringify({ jsonapi: { version: '1.1' }, ...(body as object) }),
    {
      status,
      headers: { 'Content-Type': JSON_API, ...headers },
    },
  );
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
    case 'gte':
      return (
        value !== null &&
        value !== undefined &&
        compare(value, Number.isNaN(Number(wanted)) ? wanted : Number(wanted)) >= 0
      );
    case 'lte':
      return (
        value !== null &&
        value !== undefined &&
        compare(value, Number.isNaN(Number(wanted)) ? wanted : Number(wanted)) <= 0
      );
    default:
      return true;
  }
}

export function createFakeServer(options: FakeServerOptions): FakeServer {
  const stores = new Map<string, Store>(
    options.collections.map(({ schema, records = [] }) => [schema.name, { schema, records: [...records] }]),
  );
  const versions = new Map<string, number>();
  const viewStores: Record<'shared' | 'personal', RecordResource[]> = {
    shared: [...(options.listViews?.shared ?? [])],
    personal: [...(options.listViews?.personal ?? [])],
  };
  const ownValues: RecordResource[] = [...(options.ownSettings ?? [])];
  const requests: FakeRequest[] = [];
  let clock = 0;
  let created = 0;
  let requestCount = 0;
  const pageSize = options.pageSize ?? 20;

  const etag = (id: string): string => `"${id}-v${versions.get(id) ?? 1}"`;
  /** A record's `ETag` is its `updatedAt`, unpadded base64url (kn-protocol `records.yaml`). */
  const recordEtag = (record: RecordResource | undefined): string => {
    const updatedAt = record?.attributes?.updatedAt;
    return typeof updatedAt === 'string' ? etagOf(updatedAt) : '"none"';
  };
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

  function filtered(store: Store, url: URL): RecordResource[] {
    let rows = [...store.records];
    for (const [key, wanted] of url.searchParams) {
      const filter = /^filter\[([^\]]+)\]\[([^\]]+)\]$/.exec(key);
      if (filter !== null) {
        const [, field = '', op = ''] = filter;
        rows = rows.filter((row) => matches(field === 'id' ? row.id : fieldValue(row, field), op, wanted));
      }
    }
    return rows;
  }

  function list(store: Store, url: URL): Response {
    const rows = filtered(store, url);
    const sort = url.searchParams.get('sort');
    if (sort !== null) {
      const levels = sort.split(',').map((part) => ({
        desc: part.startsWith('-'),
        field: part.startsWith('-') ? part.slice(1) : part,
      }));
      rows.sort((a, b) => {
        for (const { field, desc } of levels) {
          const order = compare(
            field === 'id' ? a.id : fieldValue(a, field),
            field === 'id' ? b.id : fieldValue(b, field),
          );
          if (order !== 0) return desc ? -order : order;
        }
        return 0;
      });
    }
    const size = Number(url.searchParams.get('page[size]') ?? pageSize);
    const number = Number(url.searchParams.get('page[number]') ?? 1);
    const totalPages = Math.ceil(rows.length / size);
    const link = (page: number): string => {
      const next = new URLSearchParams(url.searchParams);
      next.set('page[number]', String(page));
      next.set('page[size]', String(size));
      return `/${FAKE_SLUG}/api/${store.schema.name}?${next.toString()}`;
    };
    return jsonResponse(200, {
      data: rows.slice((number - 1) * size, number * size),
      meta: { page: { number, size, total: rows.length, totalPages } },
      links: {
        self: link(number),
        first: link(1),
        last: link(Math.max(totalPages, 1)),
        prev: number > 1 ? link(number - 1) : null,
        next: number < totalPages ? link(number + 1) : null,
      },
    });
  }

  type Relationships = NonNullable<RecordResource['relationships']>;
  interface Body {
    readonly attributes: Record<string, unknown>;
    readonly relationships: Relationships;
    /** Attribute values and relationship target ids, by field. */
    readonly values: Record<string, unknown>;
  }

  /** Spec p2/40 rules 2 and 6: the media type, `data.type`, `data.id`, references as relationships. */
  function readBody(store: Store, request: FakeRequest, id: string | undefined): Body | Response {
    if (request.headers.get('Content-Type') !== JSON_API) {
      return errorResponse(415, 'UNSUPPORTED_MEDIA_TYPE', 'Content-Type must be application/vnd.api+json', {
        source: { header: 'Content-Type' },
      });
    }
    const data = (request.body as { data?: Record<string, unknown> } | undefined)?.data;
    if (data === undefined || typeof data !== 'object') {
      return errorResponse(400, 'INVALID_BODY', 'The body must be a JSON:API document');
    }
    if (data.type !== store.schema.name) {
      return errorResponse(409, 'TYPE_CONFLICT', `Resource type '${String(data.type)}' does not match`);
    }
    if (id === undefined && data.id !== undefined) {
      return errorResponse(403, 'CLIENT_ID_UNSUPPORTED', 'Client-generated ids are not supported');
    }
    if (id !== undefined && data.id !== id) {
      return errorResponse(data.id === undefined ? 400 : 409, 'ID_CONFLICT', `Resource id does not match '${id}'`);
    }
    const attributes = { ...((data.attributes as Record<string, unknown> | undefined) ?? {}) };
    const relationships = { ...((data.relationships as Relationships | undefined) ?? {}) };
    const references = store.schema.fields.filter((field) => field.reference !== undefined);
    const misplaced = references.find((field) => field.name in attributes);
    if (misplaced !== undefined) {
      return jsonResponse(400, {
        errors: [
          {
            status: '400',
            code: 'relationship',
            title: 'Validation Error',
            detail: `${misplaced.name} is a relationship`,
            source: { pointer: `/data/attributes/${misplaced.name}` },
            meta: { requestId: 'req-fake' },
          },
        ],
      });
    }
    const values: Record<string, unknown> = { ...attributes };
    for (const [name, relationship] of Object.entries(relationships)) {
      const linkage = 'data' in relationship ? relationship.data : undefined;
      if (Array.isArray(linkage)) {
        continue;
      }
      values[name] = linkage?.id ?? null;
    }
    return { attributes, relationships, values };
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

  function aggregateOf(store: Store, url: URL): Response {
    if (options.aggregateTooLarge === true) {
      return errorResponse(400, 'AGGREGATE_TOO_LARGE', 'Too many groups');
    }
    const rows = filtered(store, url);
    const by = (url.searchParams.get('groupBy') ?? '').split(',').filter(Boolean);
    const sums = (url.searchParams.get('sumOf') ?? '').split(',').filter(Boolean);
    const groups = new Map<
      string,
      { key: Record<string, unknown>; count: number; sum: Record<string, number | null> }
    >();
    for (const row of rows) {
      const key = Object.fromEntries(by.map((name) => [name, fieldValue(row, name) ?? null]));
      const id = JSON.stringify(key);
      const group = groups.get(id) ?? { key, count: 0, sum: Object.fromEntries(sums.map((name) => [name, null])) };
      group.count += 1;
      for (const name of sums) {
        const value = fieldValue(row, name);
        if (typeof value === 'number') group.sum[name] = (group.sum[name] ?? 0) + value;
      }
      groups.set(id, group);
    }
    const self = `/${FAKE_SLUG}/api/${store.schema.name}/_aggregate?${url.searchParams.toString()}`;
    return jsonResponse(200, {
      data: {
        type: 'record-aggregates',
        id: '0'.repeat(32),
        attributes: {
          groupBy: by,
          total: rows.length,
          groups: [...groups.values()]
            .sort((a, b) => b.count - a.count)
            .map((group) => (sums.length === 0 ? { key: group.key, count: group.count } : group)),
        },
        relationships: { collection: { data: { type: 'collections', id: store.schema.name } } },
        links: { self },
      },
      links: { self },
    });
  }

  function listViews(kind: 'shared' | 'personal', viewId: string | undefined, request: FakeRequest): Response {
    const rows = viewStores[kind];
    const base = kind === 'shared' ? '/api/list-views' : '/api/me/list-views';
    const body = (request.body as { data?: { attributes?: Record<string, unknown>; relationships?: unknown } })?.data;
    const conflict = (attributes: Record<string, unknown>, collectionId: unknown, self?: string) =>
      attributes.isDefault === true
        ? rows.find(
            (row) =>
              row.id !== self &&
              row.attributes.isDefault === true &&
              (row.relationships?.collectionId as { data?: { id?: string } } | undefined)?.data?.id === collectionId,
          )
        : undefined;
    if (viewId === undefined) {
      if (request.method === 'GET') {
        const wanted = request.url.searchParams.get('filter[collectionId][eq]');
        const data = rows.filter(
          (row) =>
            wanted === null ||
            (row.relationships?.collectionId as { data?: { id?: string } } | undefined)?.data?.id === wanted,
        );
        const self = `/${FAKE_SLUG}${base}`;
        return jsonResponse(200, {
          data,
          meta: { page: { number: 1, size: data.length, total: data.length, totalPages: 1 } },
          links: { self, first: self, last: self, prev: null, next: null },
        });
      }
      if (request.method === 'POST') {
        const attributes = { ...(body?.attributes ?? {}) };
        const relationships = (body?.relationships ?? {}) as NonNullable<RecordResource['relationships']>;
        const collectionId = (relationships.collectionId as { data?: { id?: string } } | undefined)?.data?.id;
        const first = conflict(attributes, collectionId);
        if (first !== undefined) {
          return errorResponse(409, 'DEFAULT_VIEW_EXISTS', 'A default view exists', {
            meta: { requestId: 'req-fake', existing: first.id },
          });
        }
        created += 1;
        const newId = `00000000-0000-7000-9000-${String(created).padStart(12, '0')}`;
        const at = now();
        const row: RecordResource = {
          type: 'list-views',
          id: newId,
          attributes: {
            isDefault: false,
            filters: [],
            sort: [],
            mode: 'table',
            ...attributes,
            createdAt: at,
            updatedAt: at,
          },
          relationships,
          links: { self: `/${FAKE_SLUG}${base}/${newId}` },
        };
        rows.push(row);
        return jsonResponse(201, { data: row }, { ETag: etag(newId) });
      }
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed');
    }
    const index = rows.findIndex((row) => row.id === viewId);
    const row = rows[index];
    if (row === undefined) {
      return errorResponse(404, 'NOT_FOUND', 'Not found');
    }
    switch (request.method) {
      case 'GET':
        return jsonResponse(200, { data: row }, { ETag: etag(viewId) });
      case 'PATCH': {
        const ifMatch = request.headers.get('If-Match');
        if (ifMatch !== null && ifMatch !== etag(viewId)) {
          return errorResponse(409, 'STALE_WRITE', 'Changed');
        }
        const attributes = body?.attributes ?? {};
        const first = conflict(
          attributes,
          (row.relationships?.collectionId as { data?: { id?: string } } | undefined)?.data?.id,
          viewId,
        );
        if (first !== undefined) {
          return errorResponse(409, 'DEFAULT_VIEW_EXISTS', 'A default view exists', {
            meta: { requestId: 'req-fake', existing: first.id },
          });
        }
        const next = { ...row, attributes: { ...row.attributes, ...attributes, updatedAt: now() } };
        rows[index] = next;
        versions.set(viewId, (versions.get(viewId) ?? 1) + 1);
        return jsonResponse(200, { data: next }, { ETag: etag(viewId) });
      }
      case 'DELETE':
        rows.splice(index, 1);
        return new Response(null, { status: 204 });
      default:
        return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed');
    }
  }

  function ownSettings(settingId: string | undefined, request: FakeRequest): Response {
    const body = (request.body as { data?: { attributes?: Record<string, unknown> } })?.data;
    if (settingId === undefined) {
      if (request.method === 'GET') {
        // As kn-core: the setting-values routes take `filter[key]` only.
        if (request.url.searchParams.has('filter[key][eq]')) {
          return jsonResponse(400, {
            errors: [{ status: '400', code: 'INVALID_QUERY', source: { parameter: 'filter[key][eq]' } }],
          });
        }
        const key = request.url.searchParams.get('filter[key]');
        const data = ownValues.filter((row) => key === null || row.attributes.key === key);
        return jsonResponse(200, { data, meta: { page: { number: 1, size: 20, total: data.length, totalPages: 1 } } });
      }
      const key = body?.attributes?.key;
      const existing = ownValues.find((row) => row.attributes.key === key);
      if (existing !== undefined) {
        return errorResponse(409, 'CONFLICT', 'A value is stored', {
          meta: { requestId: 'req-fake', id: existing.id },
        });
      }
      created += 1;
      const row: RecordResource = {
        type: 'setting-values',
        id: `00000000-0000-7000-a000-${String(created).padStart(12, '0')}`,
        attributes: { key, value: body?.attributes?.value },
        links: { self: `/${FAKE_SLUG}/api/me/setting-values` },
      };
      ownValues.push(row);
      return jsonResponse(201, { data: row });
    }
    const index = ownValues.findIndex((row) => row.id === settingId);
    const row = ownValues[index];
    if (row === undefined) return errorResponse(404, 'NOT_FOUND', 'Not found');
    const next = { ...row, attributes: { ...row.attributes, value: body?.attributes?.value } };
    ownValues[index] = next;
    return jsonResponse(200, { data: next });
  }

  function route(request: FakeRequest): Response {
    const { method, path, url } = request;
    if (method === 'GET' && path === '/api/field-types') {
      const data = options.fieldTypes.map((type) => ({
        type: 'field-types',
        id: type.key,
        attributes: { ...type, active: true },
        links: { self: `/${FAKE_SLUG}${path}/${type.key}` },
      }));
      const self = `/${FAKE_SLUG}${path}`;
      return jsonResponse(200, {
        data,
        meta: { page: { number: 1, size: data.length, total: data.length, totalPages: 1 } },
        links: { self, first: self, last: self, prev: null, next: null },
      });
    }
    const definition = /^\/api\/collection-definitions\/([^/]+)$/.exec(path);
    if (definition !== null) {
      const store = stores.get(decodeURIComponent(definition[1] ?? ''));
      return store === undefined
        ? errorResponse(404, 'NOT_FOUND', 'Collection not found')
        : jsonResponse(200, {
            data: {
              type: 'collection-definitions',
              id: store.schema.name,
              attributes: store.schema,
              relationships: {
                collection: { data: { type: 'collections', id: store.schema.name } },
                fieldRecords: { data: [] },
              },
              links: { self: `/${FAKE_SLUG}${path}` },
            },
          });
    }
    const aggregate = /^\/api\/([^/]+)\/_aggregate$/.exec(path);
    if (aggregate !== null && method === 'GET') {
      const store = stores.get(aggregate[1] ?? '');
      return store === undefined ? errorResponse(404, 'NOT_FOUND', 'Collection not found') : aggregateOf(store, url);
    }
    const views = /^\/api\/(me\/)?list-views(?:\/([^/]+))?$/.exec(path);
    if (views !== null) {
      return listViews(views[1] === undefined ? 'shared' : 'personal', views[2], request);
    }
    const own = /^\/api\/me\/setting-values(?:\/([^/]+))?$/.exec(path);
    if (own !== null) {
      return ownSettings(own[1], request);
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
        const body = readBody(store, request, undefined);
        if (body instanceof Response) {
          return body;
        }
        const invalid = validate(store, body.values, true);
        if (invalid !== null) {
          return invalid;
        }
        created += 1;
        const at = now();
        const newId = `00000000-0000-7000-8000-${String(created).padStart(12, '0')}`;
        const self = `/${FAKE_SLUG}/api/${store.schema.name}/${newId}`;
        const record: RecordResource = {
          type: store.schema.name,
          id: newId,
          attributes: { ...body.attributes, createdAt: at, updatedAt: at },
          relationships: { ...body.relationships, createdBy: { data: null }, updatedBy: { data: null } },
          links: { self },
        };
        store.records.push(record);
        return jsonResponse(201, { data: record }, { ETag: recordEtag(record), Location: self });
      }
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed');
    }
    const index = store.records.findIndex((record) => record.id === id);
    const record = store.records[index];
    if (record === undefined) {
      return errorResponse(404, 'NOT_FOUND', `Record '${id}' not found in collection '${store.schema.name}'`);
    }
    const ifMatch = request.headers.get('If-Match');
    if (method !== 'GET' && ifMatch !== null && ifMatch !== recordEtag(record)) {
      return errorResponse(409, 'STALE_WRITE', 'The record was changed by someone else');
    }
    switch (method) {
      case 'GET':
        return jsonResponse(200, { data: record }, { ETag: recordEtag(record) });
      case 'PATCH': {
        const body = readBody(store, request, id);
        if (body instanceof Response) {
          return body;
        }
        const invalid = validate(store, body.values, false);
        if (invalid !== null) {
          return invalid;
        }
        touch(store.schema.name, id, body.attributes);
        const touched = store.records[index] ?? record;
        store.records[index] = { ...touched, relationships: { ...touched.relationships, ...body.relationships } };
        return jsonResponse(200, { data: store.records[index] }, { ETag: recordEtag(store.records[index]) });
      }
      case 'DELETE': {
        const count = options.cascades?.[id];
        if (count !== undefined && url.searchParams.get('confirmDestructive') !== 'true') {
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
    views: (kind) => viewStores[kind],
    ownSettings: () => ownValues,
    touch,
  };
}
