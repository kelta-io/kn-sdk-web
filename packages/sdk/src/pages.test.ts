import { describe, expect, it, vi } from 'vitest';
import { createApiClient } from './http/client.ts';
import { ApiError } from './http/errors.ts';
import { fetchAllPages, MAX_PAGES } from './pages.ts';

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
      .mockResolvedValueOnce(page([1, 2], '/api/things?page[number]=2&page[size]=2'))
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

  it('stops after MAX_PAGES', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => page([0], '/api/things?page[number]=2'));
    const client = createApiClient({ slug: 'example', origin: ORIGIN, timeoutMs: () => 1000, fetch });
    expect(await fetchAllPages(client, '/api/things')).toHaveLength(MAX_PAGES);
  });
});
