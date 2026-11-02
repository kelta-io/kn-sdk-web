/**
 * React Query hooks over the record API (spec p1/11 → Catalog v0, `@kn/sdk`). The client already
 * retries reads (503, timeouts, network), so the queries never retry again.
 */
import {
  keepPreviousData,
  type QueryKey,
  queryOptions,
  type UseMutationResult,
  type UseQueryResult,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useApi } from './context.tsx';
import type { ApiClient, ApiResponse } from './http/client.ts';
import type { QueryParams } from './http/destination.ts';
import { recordPath, resourceBody } from './jsonapi.ts';
import { fetchAllByKey } from './pages.ts';
import type { CollectionSchema, RecordDocument, RecordListDocument, RecordResource } from './protocol.ts';

/** Query keys, so a page can invalidate what a block reads. Every key starts with the slug. */
export const recordKeys = {
  all: (slug: string): QueryKey => ['kn', slug],
  collection: (slug: string, collection: string): QueryKey => ['kn', slug, 'records', collection],
  list: (slug: string, collection: string, query: QueryParams): QueryKey => [
    'kn',
    slug,
    'records',
    collection,
    'list',
    query,
  ],
  one: (slug: string, collection: string, id: string): QueryKey => ['kn', slug, 'records', collection, 'one', id],
  schema: (slug: string, collection: string): QueryKey => ['kn', slug, 'schema', collection],
  fieldTypes: (slug: string): QueryKey => ['kn', slug, 'field-types'],
};

export interface UseRecordsOptions {
  readonly enabled?: boolean;
  /** Keep showing the previous page while the next one loads. */
  readonly keepPrevious?: boolean;
}

/** The query of one page of a collection, for `useQueries` (reference labels, stats). */
export function recordsQuery(client: ApiClient, collection: string, query: QueryParams) {
  return queryOptions({
    queryKey: recordKeys.list(client.slug, collection, query),
    queryFn: async ({ signal }) =>
      (await client.get<RecordListDocument>(recordPath(collection), { query, signal })).data,
    retry: false,
  });
}

/** One page of a collection: `GET /api/<collection>?…` (spec p1/08 list grammar). */
export function useRecords(
  collection: string,
  query: QueryParams,
  options: UseRecordsOptions = {},
): UseQueryResult<RecordListDocument> {
  const client = useApi();
  return useQuery({
    ...recordsQuery(client, collection, query),
    enabled: options.enabled ?? true,
    ...(options.keepPrevious === true ? { placeholderData: keepPreviousData } : {}),
  });
}

export interface RecordWithEtag {
  readonly record: RecordResource;
  readonly etag: string | null;
}

/** One record and its `ETag` (sent back as `If-Match` on writes). */
export function useRecord(
  collection: string,
  id: string,
  options: { readonly enabled?: boolean } = {},
): UseQueryResult<RecordWithEtag> {
  const client = useApi();
  return useQuery({
    queryKey: recordKeys.one(client.slug, collection, id),
    queryFn: async ({ signal }) => {
      const response = await client.get<RecordDocument>(recordPath(collection, id), { signal });
      return { record: response.data.data, etag: response.etag };
    },
    retry: false,
    enabled: options.enabled ?? true,
  });
}

/** The query of a collection's schema, for `useQueries`. */
export function collectionSchemaQuery(client: ApiClient, name: string) {
  return queryOptions({
    queryKey: recordKeys.schema(client.slug, name),
    queryFn: async ({ signal }) =>
      (await client.get<CollectionSchema>(`/api/collections/${encodeURIComponent(name)}/schema`, { signal })).data,
    retry: false,
    staleTime: 60_000,
  });
}

/** `GET /api/collections/<name>/schema`: fields, display field, read-only flag, checks. */
export function useCollectionSchema(
  name: string,
  options: { readonly enabled?: boolean } = {},
): UseQueryResult<CollectionSchema> {
  const client = useApi();
  return useQuery({ ...collectionSchemaQuery(client, name), enabled: options.enabled ?? true });
}

/** A value a field type stores beside the field's value, served as the attribute `<field>_<suffix>` (spec p2/05). */
export interface FieldTypeCompanion {
  readonly suffix: string;
  readonly displayName: string;
}

export interface FieldTypeEntry {
  readonly key: string;
  readonly displayName: string;
  /** The control's key (and the display's, without a `formatter`). */
  readonly renderer: string | null;
  /** The display's key when it differs from the control's (spec p2/05 D12). */
  readonly formatter: string | null;
  readonly companions: readonly FieldTypeCompanion[];
  readonly active: boolean;
}

function companionsOf(value: unknown): FieldTypeCompanion[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((item: unknown) => {
    if (typeof item !== 'object' || item === null) {
      return [];
    }
    const { suffix, displayName } = item as Record<string, unknown>;
    return typeof suffix === 'string'
      ? [{ suffix, displayName: typeof displayName === 'string' ? displayName : suffix }]
      : [];
  });
}

/** The `field-types` catalog (spec p1/03, p2/05): type key → its renderer, formatter, companions and display name. */
export function useFieldTypes(): UseQueryResult<ReadonlyMap<string, FieldTypeEntry>> {
  const client = useApi();
  return useQuery({
    queryKey: recordKeys.fieldTypes(client.slug),
    queryFn: async ({ signal }) => {
      const rows = await fetchAllByKey(client, '/api/field-types', 'key', [], { signal });
      const entries = new Map<string, FieldTypeEntry>();
      for (const row of rows) {
        const a = row.attributes;
        if (typeof a.key === 'string') {
          entries.set(a.key, {
            key: a.key,
            displayName: typeof a.displayName === 'string' ? a.displayName : a.key,
            renderer: typeof a.renderer === 'string' ? a.renderer : null,
            formatter: typeof a.formatter === 'string' ? a.formatter : null,
            companions: companionsOf(a.companions),
            active: a.active !== false,
          });
        }
      }
      return entries;
    },
    retry: false,
    staleTime: 5 * 60_000,
  });
}

export function useCreateRecord(
  collection: string,
): UseMutationResult<ApiResponse<RecordDocument>, Error, Readonly<Record<string, unknown>>> {
  const client = useApi();
  const queries = useQueryClient();
  return useMutation({
    mutationFn: (attributes) =>
      client.post<RecordDocument>(recordPath(collection), resourceBody(collection, attributes)),
    onSuccess: () => queries.invalidateQueries({ queryKey: recordKeys.collection(client.slug, collection) }),
  });
}

export interface UpdateRecordInput {
  readonly id: string;
  readonly attributes: Readonly<Record<string, unknown>>;
  readonly ifMatch?: string | null;
}

export function useUpdateRecord(collection: string): UseMutationResult<RecordWithEtag, Error, UpdateRecordInput> {
  const client = useApi();
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, attributes, ifMatch }) => {
      const response = await client.patch<RecordDocument>(
        recordPath(collection, id),
        resourceBody(collection, attributes, id),
        ifMatch === undefined || ifMatch === null ? {} : { ifMatch },
      );
      return { record: response.data.data, etag: response.etag };
    },
    onSuccess: async (result, { id }) => {
      queries.setQueryData(recordKeys.one(client.slug, collection, id), result);
      await queries.invalidateQueries({
        queryKey: [...recordKeys.collection(client.slug, collection), 'list'],
      });
    },
  });
}

export interface DeleteRecordInput {
  readonly id: string;
  readonly ifMatch?: string | null;
  /** `?force=true`, after a `409` `CONFIRMATION_REQUIRED` was confirmed. */
  readonly force?: boolean;
}

export function useDeleteRecord(collection: string): UseMutationResult<ApiResponse<unknown>, Error, DeleteRecordInput> {
  const client = useApi();
  const queries = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ifMatch, force }) =>
      client.delete(recordPath(collection, id), {
        ...(ifMatch === undefined || ifMatch === null ? {} : { ifMatch }),
        ...(force === true ? { query: { force: 'true' } } : {}),
      }),
    // The one-record query stays: the detail that deleted it is still mounted, and removing it
    // there would refetch a 404 before the page navigates away.
    onSuccess: async () => {
      await queries.invalidateQueries({ queryKey: [...recordKeys.collection(client.slug, collection), 'list'] });
    },
  });
}
