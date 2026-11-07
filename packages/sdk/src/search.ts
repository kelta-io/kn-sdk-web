/**
 * The search client (kn-dev spec p2/32 → §9.4, §9.7, §9.10; kn-protocol `openapi/core/search.yaml`):
 * one search across every user collection the caller may read, the index status of each
 * collection, and the durable reindex job. The client holds no copy of the server's minimum
 * query length: a short text is sent, and the server's empty answer is the rule. A failure is an
 * `ApiError`, never an empty result (C13).
 */
import type { ApiClient, RequestOptions } from './http/client.ts';
import { ApiError } from './http/errors.ts';
import type {
  SearchHit,
  SearchHitList,
  SearchIndex,
  SearchIndexList,
  SearchReindex,
  SearchReindexDocument,
} from './protocol.ts';

type Signal = Pick<RequestOptions, 'signal'>;

function signalOf(options: Signal): Signal {
  return options.signal === undefined ? {} : { signal: options.signal };
}

function invalid(detail: string, response: { readonly status: number; readonly requestId: string | null }): ApiError {
  return new ApiError({
    kind: 'http',
    status: response.status,
    requestId: response.requestId,
    errors: [{ code: 'INVALID_RESPONSE', detail }],
  });
}

export interface SearchOptions extends Signal {
  /** `page[size]`; the server's default (`search.page.default-size`) when absent, clamped to its maximum. */
  readonly pageSize?: number;
}

/**
 * `GET /api/_search?filter[text]=…`: the top page of hits in rank order, each the record's own
 * `type` (its collection) and `id` with `meta.label`. A text below the server's minimum length
 * answers no hits.
 */
export async function search(
  client: ApiClient,
  text: string,
  options: SearchOptions = {},
): Promise<readonly SearchHit[]> {
  const response = await client.get<SearchHitList>('/api/_search', {
    query: {
      'filter[text]': text,
      ...(options.pageSize === undefined ? {} : { 'page[size]': String(options.pageSize) }),
    },
    ...signalOf(options),
  });
  if (!Array.isArray(response.data?.data)) {
    throw invalid('/api/_search did not answer a list', response);
  }
  return response.data.data;
}

export interface SearchIndexes {
  /** One per active user collection, by collection name. */
  readonly indexes: readonly SearchIndex[];
  /** `meta.totalIndexed`: the sum of every collection's `indexedRecords`. */
  readonly totalIndexed: number;
}

/** `GET /api/admin/search-indexes`: every collection's coverage counts and active job (`CUSTOMIZE_APPLICATION`). */
export async function fetchSearchIndexes(client: ApiClient, options: Signal = {}): Promise<SearchIndexes> {
  const response = await client.get<SearchIndexList>('/api/admin/search-indexes', signalOf(options));
  const document = response.data;
  if (!Array.isArray(document?.data) || typeof document.meta?.totalIndexed !== 'number') {
    throw invalid('/api/admin/search-indexes did not answer a list with meta.totalIndexed', response);
  }
  return { indexes: document.data, totalIndexed: document.meta.totalIndexed };
}

/**
 * `POST /api/admin/search-reindexes`: starts a reindex of `collection` (a user collection's name),
 * or of every user collection when it is `null`. Answers `202` with the job at once; a start while
 * a job for the same scope is active returns that job.
 */
export async function startSearchReindex(
  client: ApiClient,
  collection: string | null,
  options: Signal = {},
): Promise<SearchReindex> {
  const response = await client.post<SearchReindexDocument>(
    '/api/admin/search-reindexes',
    { data: { type: 'search-reindexes', attributes: collection === null ? {} : { collection } } },
    signalOf(options),
  );
  return response.data.data;
}

/** `GET /api/admin/search-reindexes/{id}`: one job, for polling its `state`. */
export async function fetchSearchReindex(client: ApiClient, id: string, options: Signal = {}): Promise<SearchReindex> {
  const response = await client.get<SearchReindexDocument>(
    `/api/admin/search-reindexes/${encodeURIComponent(id)}`,
    signalOf(options),
  );
  return response.data.data;
}

/** Whether a job has stopped (`DONE` or `FAILED`): polling it further changes nothing. */
export function isReindexFinished(job: SearchReindex): boolean {
  return job.attributes.state === 'DONE' || job.attributes.state === 'FAILED';
}
