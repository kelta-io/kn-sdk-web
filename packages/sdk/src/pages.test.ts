import { describe, expect, it, vi } from 'vitest';
import { createApiClient } from './http/client.ts';
import { ApiError } from './http/errors.ts';
import { fetchAllByKey, fetchAllPages, MAX_PAGES } from './pages.ts';

const ORIGIN = 'https://app.example.com';

function page(data: unknown[], next: string | null): Response {
  return new Response(JSON.stringify({ data, links: { next } }), {
    status: 200,
    headers: { 'Content-Type': 'application/vnd.api+json' },
  });
}

describe('fetchAllPages', () => {
  it('follows links.next through the client', async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(page([1, 2], '/example/api/things?page[number]=2&page[size]=2'))
      .mockResolvedValueOnce(page([3], null));
    const client = createApiClient({ slug: 'example', origin: ORIGIN, timeoutMs: () => 1000, fetch });
    expect(await fetchAllPages<number>(client, '/api/things', { sort: 'name' })).toEqual([1, 2, 3]);
    expect(String(fetch.mock.calls[0]?.[0])).toBe(`${ORIGIN}/example/api/things?sort=name`);
    expect(String(fetch.mock.calls[1]?.[0])).toBe(`${ORIGIN}/example/api/things?page[number]=2&page[size]=2`);
  });

  it('refuses a next link outside the workspace API without fetching it', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(page([1], 'https://elsewhere.example.com/x'));
    const client = createApiClient({ slug: 'example', origin: ORIGIN, timeoutMs: () => 1000, fetch });
    await expect(fetchAllPages(client, '/api/things')).rejects.toBeInstanceOf(ApiError);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it('refuses a next link without the slug (spec p2/40 D8) without fetching it', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(page([1], '/api/things?page[number]=2'));
    const client = createApiClient({ slug: 'example', origin: ORIGIN, timeoutMs: () => 1000, fetch });
    await expect(fetchAllPages(client, '/api/things')).rejects.toMatchObject({ kind: 'refused' });
    expect(fetch).toHaveBeenCalledOnce();
  });

  it('stops after MAX_PAGES', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => page([0], '/example/api/things?page[number]=2'));
    const client = createApiClient({ slug: 'example', origin: ORIGIN, timeoutMs: () => 1000, fetch });
    expect(await fetchAllPages(client, '/api/things')).toHaveLength(MAX_PAGES);
  });
});

/** A list endpoint over `rows` (sorted by `name`, two per page) that changes between requests. */
function shiftingList(rows: string[], between: (call: number) => void) {
  let call = 0;
  return vi.fn<typeof globalThis.fetch>(async (input) => {
    const url = new URL(String(input));
    between(call);
    call += 1;
    const after = url.searchParams.get('filter[name][gt]');
    const number = Number(url.searchParams.get('page[number]') ?? '1');
    const sorted = [...rows].sort();
    const from = after === null ? (number - 1) * 2 : sorted.findIndex((name) => name > after);
    const slice = from < 0 ? [] : sorted.slice(from, from + 2);
    const more = from >= 0 && from + 2 < sorted.length;
    const next = more ? `/example/api/things?page[number]=${number + 1}&page[size]=2` : null;
    return page(
      slice.map((name) => ({ type: 'things', id: name, attributes: { name } })),
      next,
    );
  });
}

describe('fetchAllByKey', () => {
  it('reads every row once while rows are created and deleted between pages', async () => {
    const rows = ['b', 'd', 'f', 'h'];
    const fetch = shiftingList(rows, (call) => {
      if (call === 1) {
        rows.push('a'); // before the page boundary: offset paging would read `d` twice
      }
      if (call === 2) {
        rows.splice(rows.indexOf('b'), 1); // offset paging would now skip a row
      }
    });
    const client = createApiClient({ slug: 'example', origin: ORIGIN, timeoutMs: () => 1000, fetch });
    const names = (await fetchAllByKey(client, '/api/things', 'name')).map((row) => row.attributes.name);
    expect(names).toEqual(['b', 'd', 'f', 'h']);
    expect(String(fetch.mock.calls[0]?.[0])).toBe(`${ORIGIN}/example/api/things?sort=name`);
    expect(decodeURIComponent(String(fetch.mock.calls[1]?.[0]))).toBe(
      `${ORIGIN}/example/api/things?sort=name&filter[name][gt]=d`,
    );
  });

  it('offset paging over the same changes reads a row twice (why the key exists)', async () => {
    const rows = ['b', 'd', 'f', 'h'];
    const fetch = shiftingList(rows, (call) => {
      if (call === 1) {
        rows.push('a');
      }
    });
    const client = createApiClient({ slug: 'example', origin: ORIGIN, timeoutMs: () => 1000, fetch });
    const names = (await fetchAllPages<{ attributes: { name: string } }>(client, '/api/things')).map(
      (row) => row.attributes.name,
    );
    expect(names).toEqual(['b', 'd', 'd', 'f', 'h']);
  });

  it('keeps the caller filters on every page', async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(
        page([{ type: 't', id: '1', attributes: { name: 'x' } }], '/example/api/things?page[number]=2'),
      )
      .mockResolvedValueOnce(page([], null));
    const client = createApiClient({ slug: 'example', origin: ORIGIN, timeoutMs: () => 1000, fetch });
    await fetchAllByKey(client, '/api/things', 'name', [['filter[active][eq]', 'true']]);
    expect(decodeURIComponent(String(fetch.mock.calls[1]?.[0]))).toBe(
      `${ORIGIN}/example/api/things?filter[active][eq]=true&sort=name&filter[name][gt]=x`,
    );
  });

  it('refuses a sort or page parameter, and a row without its key', async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(page([{ type: 't', id: '1', attributes: {} }], '/example/api/things?page[number]=2'));
    const client = createApiClient({ slug: 'example', origin: ORIGIN, timeoutMs: () => 1000, fetch });
    await expect(fetchAllByKey(client, '/api/things', 'name', [['sort', 'x']])).rejects.toBeInstanceOf(ApiError);
    await expect(fetchAllByKey(client, '/api/things', 'name', [['page[size]', '5']])).rejects.toBeInstanceOf(ApiError);
    expect(fetch).not.toHaveBeenCalled();
    await expect(fetchAllByKey(client, '/api/things', 'name')).rejects.toBeInstanceOf(ApiError);
  });

  it('stops after MAX_PAGES', async () => {
    let n = 0;
    const fetch = vi.fn<typeof globalThis.fetch>(async () => {
      n += 1;
      return page(
        [{ type: 't', id: String(n), attributes: { name: `n${String(n).padStart(4, '0')}` } }],
        '/example/api/things?page[number]=2',
      );
    });
    const client = createApiClient({ slug: 'example', origin: ORIGIN, timeoutMs: () => 1000, fetch });
    expect(await fetchAllByKey(client, '/api/things', 'name')).toHaveLength(MAX_PAGES);
  });
});
