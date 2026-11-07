import { describe, expect, it, vi } from 'vitest';
import { createApiClient } from './http/client.ts';
import { ApiError } from './http/errors.ts';
import { fetchSearchIndexes, fetchSearchReindex, isReindexFinished, search, startSearchReindex } from './search.ts';

const ORIGIN = 'https://app.example.com';
const JOB = '0190a000-0000-7000-8000-000000000301';

function reply(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify({ jsonapi: { version: '1.1' }, ...(body as object) }), {
    status,
    headers: { 'Content-Type': 'application/vnd.api+json', ...headers },
  });
}

function setup(...answers: Response[]) {
  const calls: { url: URL; init: RequestInit }[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: new URL(String(input)), init: init ?? {} });
    return answers.shift() ?? new Response(null, { status: 204 });
  });
  return {
    calls,
    client: createApiClient({ slug: 'example', origin: ORIGIN, timeoutMs: () => 1000, fetch, sleep: async () => {} }),
  };
}

const hit = {
  type: 'tickets',
  id: '0190a000-0000-7000-8000-000000000101',
  attributes: { subject: 'Printer offline' },
  links: { self: '/example/api/tickets/0190a000-0000-7000-8000-000000000101' },
  meta: { label: 'Printer offline' },
};

const job = (state: string) => ({
  type: 'search-reindexes',
  id: JOB,
  attributes: {
    collection: 'tickets',
    state,
    indexed: 0,
    errorClass: null,
    createdAt: '2026-11-07T03:00:00Z',
    updatedAt: '2026-11-07T03:00:00Z',
    finishedAt: null,
  },
  links: { self: `/example/api/admin/search-reindexes/${JOB}` },
});

describe('search', () => {
  it('sends filter[text] and page[size] and returns the hits in order', async () => {
    const { calls, client } = setup(reply(200, { data: [hit], links: { self: '/example/api/_search' } }));
    const hits = await search(client, 'print', { pageSize: 5 });
    expect(hits).toEqual([hit]);
    expect(calls[0]?.url.pathname).toBe('/example/api/_search');
    expect(calls[0]?.url.searchParams.get('filter[text]')).toBe('print');
    expect(calls[0]?.url.searchParams.get('page[size]')).toBe('5');
  });

  it('sends a short text as typed: the server owns the minimum length', async () => {
    const { calls, client } = setup(reply(200, { data: [], links: { self: '/example/api/_search' } }));
    expect(await search(client, 'a')).toEqual([]);
    expect(calls[0]?.url.searchParams.get('filter[text]')).toBe('a');
    expect(calls[0]?.url.searchParams.has('page[size]')).toBe(false);
  });

  it('a failure is an error, never an empty result', async () => {
    const busy = () =>
      reply(503, { errors: [{ status: '503', code: 'DATABASE_BUSY', title: 'Busy' }] }, { 'Retry-After': '1' });
    const { client } = setup(busy(), busy(), busy(), busy());
    await expect(search(client, 'print')).rejects.toBeInstanceOf(ApiError);
  });
});

describe('search indexes and reindex', () => {
  it('reads every collection and meta.totalIndexed', async () => {
    const index = {
      type: 'search-indexes',
      id: '0190a000-0000-7000-8000-000000000201',
      attributes: {
        collection: 'tickets',
        indexableRecords: 2,
        indexedRecords: 2,
        missingRecords: 0,
        staleRecords: 0,
        orphanRecords: 0,
        failedRecords: 0,
        checkedAt: null,
      },
      relationships: { reindex: { data: null } },
      links: { self: '/example/api/admin/search-indexes/0190a000-0000-7000-8000-000000000201' },
    };
    const { calls, client } = setup(
      reply(200, { data: [index], links: { self: '/example/api/admin/search-indexes' }, meta: { totalIndexed: 2 } }),
    );
    expect(await fetchSearchIndexes(client)).toEqual({ indexes: [index], totalIndexed: 2 });
    expect(calls[0]?.url.pathname).toBe('/example/api/admin/search-indexes');
  });

  it('refuses a list without meta.totalIndexed', async () => {
    const { client } = setup(reply(200, { data: [], links: { self: '/example/api/admin/search-indexes' } }));
    await expect(fetchSearchIndexes(client)).rejects.toMatchObject({ errors: [{ code: 'INVALID_RESPONSE' }] });
  });

  it('starts a reindex of one collection or of all', async () => {
    const location = `/example/api/admin/search-reindexes/${JOB}`;
    const { calls, client } = setup(
      reply(202, { data: job('PENDING') }, { 'Content-Location': location }),
      reply(202, { data: { ...job('PENDING'), attributes: { ...job('PENDING').attributes, collection: null } } }),
    );
    expect((await startSearchReindex(client, 'tickets')).id).toBe(JOB);
    expect(calls[0]?.init.method).toBe('POST');
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({
      data: { type: 'search-reindexes', attributes: { collection: 'tickets' } },
    });
    await startSearchReindex(client, null);
    expect(JSON.parse(String(calls[1]?.init.body))).toEqual({ data: { type: 'search-reindexes', attributes: {} } });
  });

  it('reads one job and says when it has finished', async () => {
    const { calls, client } = setup(reply(200, { data: job('RUNNING') }), reply(200, { data: job('DONE') }));
    const running = await fetchSearchReindex(client, JOB);
    expect(calls[0]?.url.pathname).toBe(`/example/api/admin/search-reindexes/${JOB}`);
    expect(isReindexFinished(running)).toBe(false);
    expect(isReindexFinished(await fetchSearchReindex(client, JOB))).toBe(true);
  });
});
