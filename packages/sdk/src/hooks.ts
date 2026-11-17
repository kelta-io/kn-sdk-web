/**
 * React Query hooks over the record API (spec p1/11 → Catalog v0, `@kn/sdk`). The client already
 * retries reads (503, timeouts, network), so the queries never retry again.
 */

import type { CollectionSchema, RecordResource } from '@kn/protocol';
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
import type { FieldTypesAttributes } from './generated/core.ts';
import type { ApiClient, ApiResponse } from './http/client.ts';
import type { JsonApiDocument, JsonApiListDocument, RecordWrite } from './jsonapi.ts';
import { fetchAllByKey } from './pages.ts';
import { type CollectionQuery, query as queryParams } from './query.ts';
import {
  type CollectionCreate,
  type CollectionUpdate,
  type RecordReadOptions,
  records,
  type SelectedRecord,
} from './records.ts';
import { fetchCollectionDefinition } from './resources.ts';
import fieldTypeSchema from './schemas/core/field-types.v1.schema.json' with { type: 'json' };
import type { CollectionTypes } from './typed.ts';

type HookRecord<C extends string, Q = unknown> = C extends keyof CollectionTypes
  ? SelectedRecord<C, Q>
  : RecordResource;
type RecordDocument<C extends string = string> = JsonApiDocument<HookRecord<C>>;
type RecordListDocument<C extends string, Q> = JsonApiListDocument<HookRecord<C, Q>>;
type CreateInput<C extends string> = C extends keyof CollectionTypes ? CollectionCreate<C> : RecordWrite;

/** Query keys, so a page can invalidate what a block reads. Every key starts with the slug. */
export const recordKeys = {
  all: (slug: string): QueryKey => ['kn', slug],
  collection: (slug: string, collection: string): QueryKey => ['kn', slug, 'records', collection],
  list: (slug: string, collection: string, query: readonly (readonly [string, string])[]): QueryKey => [
    'kn',
    slug,
    'records',
    collection,
    'list',
    query,
  ],
  one: (slug: string, collection: string, id: string, query: readonly (readonly [string, string])[] = []): QueryKey =>
    query.length === 0
      ? ['kn', slug, 'records', collection, 'one', id]
      : ['kn', slug, 'records', collection, 'one', id, query],
  schemas: (slug: string): QueryKey => ['kn', slug, 'schema'],
  schema: (slug: string, collection: string): QueryKey => ['kn', slug, 'schema', collection],
  fieldTypes: (slug: string): QueryKey => ['kn', slug, 'field-types'],
};

export interface UseRecordsOptions {
  readonly enabled?: boolean;
  /** Keep showing the previous page while the next one loads. */
  readonly keepPrevious?: boolean;
}

/** The query of one page of a collection, for `useQueries` (reference labels, stats). */
export function recordsQuery<C extends string, const Q extends CollectionQuery<C> = CollectionQuery<C>>(
  client: ApiClient,
  collection: C,
  query?: Q,
) {
  return queryOptions({
    queryKey: recordKeys.list(client.slug, collection, queryParams<C>(query)),
    queryFn: async ({ signal }) =>
      (await records(client, collection).list(query, { signal })).document as unknown as RecordListDocument<C, Q>,
    retry: false,
  });
}

/** One page of a collection: `GET /api/<collection>?…` (spec p1/08 list grammar). */
export function useRecords<C extends string, const Q extends CollectionQuery<C> = CollectionQuery<C>>(
  collection: C,
  query?: Q,
  options: UseRecordsOptions = {},
): UseQueryResult<RecordListDocument<C, Q>> {
  const client = useApi();
  return useQuery({
    ...recordsQuery(client, collection, query),
    enabled: options.enabled ?? true,
    ...(options.keepPrevious === true ? { placeholderData: keepPreviousData } : {}),
  });
}

export interface RecordWithEtag<C extends string = string, Q = unknown> {
  readonly record: HookRecord<C, Q>;
  readonly etag: string | null;
  /** What `WARNING` validation rules reported on the write that answered this (spec p2/26 C1). */
  readonly warnings?: readonly ValidationWarning[];
}

/** One entry of a write answer's `meta.validationWarnings` (spec p2/26 C1). */
export interface ValidationWarning {
  readonly rule: string;
  readonly message: string;
  readonly field?: string;
}

/** The `meta.validationWarnings` of a write's answer; `[]` without any. */
export function validationWarnings(document: unknown): readonly ValidationWarning[] {
  const meta = (document as { readonly meta?: { readonly validationWarnings?: unknown } } | null)?.meta;
  return Array.isArray(meta?.validationWarnings) ? (meta.validationWarnings as ValidationWarning[]) : [];
}

function warningsOf(document: unknown): { readonly warnings?: readonly ValidationWarning[] } {
  const warnings = validationWarnings(document);
  return warnings.length === 0 ? {} : { warnings };
}

/** One record and its `ETag` (sent back as `If-Match` on writes). */
export function useRecord<
  C extends string,
  const Q extends Omit<RecordReadOptions<C>, 'signal'> = Omit<RecordReadOptions<C>, 'signal'>,
>(
  collection: C,
  id: string,
  options: Q & { readonly enabled?: boolean } = {} as Q,
): UseQueryResult<RecordWithEtag<C, Q>> {
  const client = useApi();
  return useQuery({
    queryKey: recordKeys.one(
      client.slug,
      collection,
      id,
      queryParams<C>({
        ...(options.fields === undefined ? {} : { fields: options.fields }),
        ...(options.include === undefined ? {} : { include: options.include }),
      }),
    ),
    queryFn: async ({ signal }) => {
      const response = await records(client, collection).get(id, { ...options, signal });
      return { record: response.data as unknown as HookRecord<C, Q>, etag: response.etag };
    },
    retry: false,
    enabled: options.enabled ?? true,
  });
}

/** The query of a collection's schema (its `collection-definitions` attributes), for `useQueries`. */
export function collectionSchemaQuery(client: ApiClient, name: string) {
  return queryOptions({
    queryKey: recordKeys.schema(client.slug, name),
    queryFn: ({ signal }) => fetchCollectionDefinition(client, name, { signal }),
    retry: false,
    staleTime: 60_000,
  });
}

/** `GET /api/collection-definitions/<name>`'s attributes: fields, display field, read-only flag, checks. */
export function useCollectionDefinition(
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

function storageType(value: unknown): FieldTypesAttributes['storageType'] | undefined {
  return typeof value === 'string' && (fieldTypeSchema.properties.storageType.enum as readonly string[]).includes(value)
    ? (value as FieldTypesAttributes['storageType'])
    : undefined;
}

export interface FieldTypeEntry {
  /** Logical storage semantics from the public catalog, independent of display formatter. */
  readonly storageType?: FieldTypesAttributes['storageType'];
  readonly many?: boolean;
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
          const storage = storageType(a.storageType);
          const config = a.storageConfig;
          entries.set(a.key, {
            ...(storage === undefined ? {} : { storageType: storage }),
            ...(typeof config === 'object' && config !== null && !Array.isArray(config)
              ? { many: (config as Record<string, unknown>).many === true }
              : {}),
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

/** `POST /api/<collection>` (`201`, `Location` = the record's `links.self`). Build the write with `recordWrite`. */
export function useCreateRecord<C extends string>(
  collection: C,
): UseMutationResult<ApiResponse<RecordDocument<C>>, Error, CreateInput<C>> {
  const client = useApi();
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async (write) => {
      const response = await records(client, collection).create(write as CollectionCreate<C>);
      return { ...response, data: response.document as unknown as RecordDocument<C> };
    },
    onSuccess: async () => {
      await queries.invalidateQueries({ queryKey: recordKeys.collection(client.slug, collection) });
      if (collection === 'global-picklists')
        await queries.invalidateQueries({ queryKey: recordKeys.schemas(client.slug) });
    },
  });
}

export type UpdateRecordInput<C extends string = string> = (C extends keyof CollectionTypes
  ? CollectionUpdate<C>
  : RecordWrite) & { readonly id: string; readonly ifMatch?: string | null };

export function useUpdateRecord<C extends string>(
  collection: C,
): UseMutationResult<RecordWithEtag<C>, Error, UpdateRecordInput<C>> {
  const client = useApi();
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ifMatch, ...write }) => {
      const response = await records(client, collection).update(
        id,
        write as CollectionUpdate<C>,
        ifMatch == null ? {} : { ifMatch },
      );
      return {
        record: response.data as unknown as HookRecord<C>,
        etag: response.etag,
        ...warningsOf(response.document),
      };
    },
    onSuccess: async (result, { id }) => {
      queries.setQueryData(recordKeys.one(client.slug, collection, id), result);
      await Promise.all([
        queries.invalidateQueries({ queryKey: recordKeys.one(client.slug, collection, id) }),
        queries.invalidateQueries({ queryKey: [...recordKeys.collection(client.slug, collection), 'list'] }),
        ...(collection === 'global-picklists'
          ? [queries.invalidateQueries({ queryKey: recordKeys.schemas(client.slug) })]
          : []),
      ]);
    },
  });
}

export interface DeleteRecordInput {
  readonly id: string;
  readonly ifMatch?: string | null;
  /** `?confirmDestructive=true`, after a `409` `CONFIRMATION_REQUIRED` was confirmed (spec p2/40 A25). */
  readonly confirmDestructive?: boolean;
}

export function useDeleteRecord(collection: string): UseMutationResult<void, Error, DeleteRecordInput> {
  const client = useApi();
  const queries = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ifMatch, confirmDestructive }) =>
      records(client, collection).delete(id, {
        ...(ifMatch === undefined || ifMatch === null ? {} : { ifMatch }),
        ...(confirmDestructive === true ? { confirmDestructive: true } : {}),
      }),
    // The one-record query stays: the detail that deleted it is still mounted, and removing it
    // there would refetch a 404 before the page navigates away.
    onSuccess: async () => {
      await queries.invalidateQueries({ queryKey: [...recordKeys.collection(client.slug, collection), 'list'] });
      if (collection === 'global-picklists')
        await queries.invalidateQueries({ queryKey: recordKeys.schemas(client.slug) });
    },
  });
}
