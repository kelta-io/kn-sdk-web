/**
 * Saved list views (spec p2/28 → The config type `list-views`): shared views at
 * `/api/list-views`, the caller's own at `/api/me/list-views` (spec p2/22 → Personal rows). The
 * owner is never in a request or a response; the collection is the `collectionId` relationship.
 */
import { type ApiClient, fetchAllPages, isApiError, type JsonApiResource } from '@kn/sdk';
import { useApi } from '@kn/sdk/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { type Condition, conditionsOf, type ModeConfig, parseSort, type SortLevel, type ViewState } from './state.ts';

export type ViewKind = 'shared' | 'personal';

export interface ListView extends ViewState {
  readonly id: string;
  readonly kind: ViewKind;
  readonly name: string;
  readonly displayName: string;
  readonly isDefault: boolean;
}

/** A view's writable attributes. */
export interface ListViewAttributes {
  readonly name: string;
  readonly displayName: string;
  readonly isDefault?: boolean;
  readonly columns: readonly string[];
  readonly filters: readonly Condition[];
  readonly sort: readonly SortLevel[];
  readonly pageSize?: number | null;
  readonly groupBy?: string | null;
  readonly mode: string;
  readonly modeConfig?: ModeConfig | null;
}

const PATHS: Readonly<Record<ViewKind, `/api/${string}`>> = {
  shared: '/api/list-views',
  personal: '/api/me/list-views',
};

function sortOf(value: unknown): SortLevel[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const text = value
    .flatMap((item) => {
      const { field, direction } = (item ?? {}) as { field?: unknown; direction?: unknown };
      return typeof field === 'string' ? [direction === 'desc' ? `-${field}` : field] : [];
    })
    .join(',');
  return parseSort(text);
}

/** A `list-views` resource as a view; a malformed member reads as its default. */
export function viewOf(resource: JsonApiResource, kind: ViewKind): ListView {
  const a = resource.attributes ?? {};
  const columns = Array.isArray(a.columns) ? a.columns.filter((name): name is string => typeof name === 'string') : [];
  const modeConfig = typeof a.modeConfig === 'object' && a.modeConfig !== null ? (a.modeConfig as ModeConfig) : null;
  return {
    id: resource.id,
    kind,
    name: typeof a.name === 'string' ? a.name : resource.id,
    displayName: typeof a.displayName === 'string' ? a.displayName : String(a.name ?? resource.id),
    isDefault: a.isDefault === true,
    columns,
    // A malformed `filters` cannot be sent, so it reads as a condition no field has: the view
    // then reads nothing, and never more than it asks for.
    filters: a.filters === undefined || a.filters === null ? [] : (conditionsOf(a.filters) ?? [MALFORMED]),
    sort: sortOf(a.sort),
    pageSize: typeof a.pageSize === 'number' ? a.pageSize : null,
    groupBy: typeof a.groupBy === 'string' ? a.groupBy : null,
    mode: typeof a.mode === 'string' ? a.mode : 'table',
    modeConfig,
  };
}

/** The condition a malformed `filters` reads as: no field is named this. */
export const MALFORMED: Condition = { field: '', op: '', value: '' };

/** The views of one collection of one kind. */
export async function fetchListViews(
  client: ApiClient,
  kind: ViewKind,
  collectionId: string,
  signal?: AbortSignal,
): Promise<ListView[]> {
  const rows = await fetchAllPages<JsonApiResource>(
    client,
    PATHS[kind],
    [['filter[collectionId][eq]', collectionId]],
    signal === undefined ? {} : { signal },
  );
  return rows.map((row) => viewOf(row, kind));
}

function body(attributes: Partial<ListViewAttributes>, collectionId?: string, id?: string): unknown {
  return {
    data: {
      type: 'list-views',
      ...(id === undefined ? {} : { id }),
      attributes,
      ...(collectionId === undefined
        ? {}
        : { relationships: { collectionId: { data: { type: 'collections', id: collectionId } } } }),
    },
  };
}

export async function createListView(
  client: ApiClient,
  kind: ViewKind,
  collectionId: string,
  attributes: ListViewAttributes,
): Promise<ListView> {
  const response = await client.post<{ readonly data: JsonApiResource }>(PATHS[kind], body(attributes, collectionId));
  return viewOf(response.data.data, kind);
}

/** `PATCH` under the row's current `ETag` (read first, as the favorites do). */
export async function updateListView(
  client: ApiClient,
  view: Pick<ListView, 'id' | 'kind'>,
  attributes: Partial<ListViewAttributes>,
): Promise<ListView> {
  const path = `${PATHS[view.kind]}/${encodeURIComponent(view.id)}` as const;
  const current = await client.get<{ readonly data: JsonApiResource }>(path);
  const response = await client.patch<{ readonly data: JsonApiResource }>(
    path,
    body(attributes, undefined, view.id),
    current.etag === null ? {} : { ifMatch: current.etag },
  );
  return viewOf(response.data.data, view.kind);
}

export async function deleteListView(client: ApiClient, view: Pick<ListView, 'id' | 'kind'>): Promise<void> {
  await client.delete(`${PATHS[view.kind]}/${encodeURIComponent(view.id)}`);
}

/** The `collections` id of a collection, from its definition's `collection` relationship. */
export async function fetchCollectionId(client: ApiClient, name: string, signal?: AbortSignal): Promise<string> {
  const response = await client.get<{
    readonly data: { readonly relationships?: { readonly collection?: { readonly data?: { readonly id?: string } } } };
  }>(`/api/collection-definitions/${encodeURIComponent(name)}`, signal === undefined ? {} : { signal });
  const id = response.data.data.relationships?.collection?.data?.id;
  if (typeof id !== 'string') {
    throw new Error(`collection-definitions/${name} names no collection`);
  }
  return id;
}

export const listViewKeys = {
  all: (slug: string, collection: string): readonly unknown[] => ['kn', slug, 'list-views', collection],
  kind: (slug: string, collection: string, kind: ViewKind): readonly unknown[] => [
    'kn',
    slug,
    'list-views',
    collection,
    kind,
  ],
  collectionId: (slug: string, collection: string): readonly unknown[] => ['kn', slug, 'collection-id', collection],
};

export interface ListViews {
  /** Undefined until both lists answered (or failed). */
  readonly shared: readonly ListView[] | undefined;
  readonly personal: readonly ListView[] | undefined;
  readonly collectionId: string | undefined;
  readonly ready: boolean;
  /** A list could not be read: the list goes on without saved views. */
  readonly failed: boolean;
  refresh(): Promise<void>;
}

const NOTHING: readonly ListView[] = [];

/** A collection's shared and personal views; `enabled` false reads nothing. */
export function useListViews(collection: string, enabled: boolean): ListViews {
  const client = useApi();
  const queries = useQueryClient();
  const id = useQuery({
    queryKey: listViewKeys.collectionId(client.slug, collection),
    queryFn: ({ signal }) => fetchCollectionId(client, collection, signal),
    enabled,
    retry: false,
    staleTime: Number.POSITIVE_INFINITY,
  });
  const collectionId = id.data;
  const read = (kind: ViewKind) => ({
    queryKey: listViewKeys.kind(client.slug, collection, kind),
    queryFn: ({ signal }: { readonly signal: AbortSignal }) =>
      fetchListViews(client, kind, collectionId ?? '', signal).catch((error: unknown) => {
        // No such route on an older server reads as no views.
        if (isApiError(error) && error.status === 404) {
          return [];
        }
        throw error;
      }),
    enabled: enabled && collectionId !== undefined,
    retry: false,
  });
  const shared = useQuery(read('shared'));
  const personal = useQuery(read('personal'));
  const failed = id.isError || shared.isError || personal.isError;
  const refresh = useCallback(
    () => queries.invalidateQueries({ queryKey: listViewKeys.all(client.slug, collection) }),
    [queries, client.slug, collection],
  );
  return {
    shared: failed ? NOTHING : shared.data,
    personal: failed ? NOTHING : personal.data,
    collectionId,
    ready: !enabled || failed || (shared.data !== undefined && personal.data !== undefined),
    failed,
    refresh,
  };
}
