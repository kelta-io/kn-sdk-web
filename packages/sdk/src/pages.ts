import type { ApiClient, RequestOptions } from './http/client.ts';
import type { QueryParams } from './http/destination.ts';
import { ApiError } from './http/errors.ts';
import type { RecordResource } from './protocol.ts';
import type { QueryPair } from './query.ts';

interface Page<T> {
  readonly data: readonly T[];
  readonly links?: { readonly next?: string | null };
}

/** Upper bound on pages followed, so a server that always answers `next` cannot loop forever. */
export const MAX_PAGES = 100;

/**
 * Every item of a list, following `links.next`. `page[number]` paging is no snapshot: a row
 * created or deleted between two pages makes another row appear twice or go missing. To read a
 * whole list another client may change meanwhile, use `fetchAllByKey`.
 *
 * Follows `links.next` under the client's link rule (spec p1/11 → HTTP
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

function refused(detail: string): ApiError {
  return new ApiError({ kind: 'refused', message: detail, errors: [{ detail }] });
}

/**
 * Every row of a list, paged by `key`: sorted by `key` ascending, each next page asked with
 * `filter[<key>][gt]=<the last row's key>`; the list's `links.next` only says whether more rows
 * follow. `key` must be a text or number field, unique and never null in the list (a
 * collection's `name`, a field type's `key`). Unlike `page[number]` paging, a row another client
 * creates or deletes between two pages never makes a row appear twice or go missing: every row
 * is read at most once, and every row that exists for the whole read is read.
 *
 * `filters` are `filter[…]` pairs kept on every page; a `sort` or `page[…]` pair is refused (the
 * key sets both), as is a row without its key.
 */
export async function fetchAllByKey<T extends { readonly id: string; readonly attributes: object } = RecordResource>(
  client: ApiClient,
  path: `/api/${string}`,
  key: string,
  filters: readonly QueryPair[] = [],
  options: Pick<RequestOptions, 'signal'> = {},
): Promise<T[]> {
  const after = `filter[${key}][gt]`;
  for (const [name] of filters) {
    if (name === 'sort' || name.startsWith('page[') || name === after) {
      throw refused(`fetchAllByKey sets ${name} itself`);
    }
  }
  const rows: T[] = [];
  let last: string | null = null;
  for (let pages = 1; ; pages += 1) {
    const query: QueryPair[] = [...filters, ['sort', key]];
    if (last !== null) {
      query.push([after, last]);
    }
    const response = await client.get<Page<T>>(path, {
      query,
      ...(options.signal === undefined ? {} : { signal: options.signal }),
    });
    const data = response.data.data;
    rows.push(...data);
    const next = response.data.links?.next;
    if (next === undefined || next === null || data.length === 0 || pages >= MAX_PAGES) {
      return rows;
    }
    const lastRow = data[data.length - 1];
    const value =
      key === 'id' ? lastRow?.id : (lastRow?.attributes as Readonly<Record<string, unknown>> | undefined)?.[key];
    if (typeof value !== 'string' && typeof value !== 'number') {
      throw refused(`a row of ${path} has no ${key}`);
    }
    last = String(value);
  }
}
