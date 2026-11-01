import type { ApiClient, RequestOptions } from './http/client.ts';
import type { QueryParams } from './http/destination.ts';

interface Page<T> {
  readonly data: readonly T[];
  readonly links?: { readonly next?: string | null };
}

/** Upper bound on pages followed, so a server that always answers `next` cannot loop forever. */
export const MAX_PAGES = 100;

/**
 * Every item of a list, following `links.next` under the client's link rule (spec p1/11 → HTTP
 * client: a `next` outside this workspace's API is refused, never fetched).
 */
export async function fetchAllPages<T>(
  client: ApiClient,
  path: `/api/${string}`,
  query?: QueryParams,
  options: Pick<RequestOptions, 'signal'> = {},
): Promise<T[]> {
  const items: T[] = [];
  let response = await client.get<Page<T>>(path, {
    ...(query === undefined ? {} : { query }),
    ...(options.signal === undefined ? {} : { signal: options.signal }),
  });
  for (let pages = 1; ; pages += 1) {
    items.push(...response.data.data);
    const next = response.data.links?.next;
    if (next === undefined || next === null || pages >= MAX_PAGES) {
      return items;
    }
    response = await client.getLink<Page<T>>(next, options.signal === undefined ? {} : { signal: options.signal });
  }
}
