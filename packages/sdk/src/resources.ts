/**
 * The non-record endpoints as resources (spec p2/40 → Non-resource endpoints): the caller
 * (`/api/me`), a collection's definition, settings writes (`setting-values`) and a record's
 * revert (`metadata-reverts`). Each helper sends one request through the client and returns the
 * parts a caller uses; an answer without what the contract promises is an `INVALID_RESPONSE`.
 */

import type {
  AdminSettingValue,
  AdminSettingValueResource,
  CollectionSchema,
  CollectionSchemaResource,
  PrincipalPermissions,
  PrincipalPermissionsResource,
  PrincipalResource,
  RecordResource,
} from '@kn/protocol';
import type { ApiClient, RequestOptions } from './http/client.ts';
import { ApiError } from './http/errors.ts';
import { findIncluded, type JsonApiDocument, recordPath } from './jsonapi.ts';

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

export interface Me {
  /** The `principals` resource: `id` the user id; `email`, `displayName`, `userType`, `status`, `platformAdmin`. */
  readonly principal: PrincipalResource;
  /** Its `principal-permissions` attributes (spec p1/06 R23–R28, p2/04). */
  readonly permissions: PrincipalPermissions;
}

/** `GET /api/me?include=permissions`: the caller and its permissions in one call (spec p1/11 boot step 6). */
export async function fetchMe(client: ApiClient, options: Signal = {}): Promise<Me> {
  const response = await client.get<JsonApiDocument<PrincipalResource>>('/api/me', {
    query: { include: 'permissions' },
    ...signalOf(options),
  });
  const principal = response.data.data;
  const link = principal.relationships.permissions.data;
  const permissions = findIncluded<PrincipalPermissionsResource>(response.data, link.type, link.id);
  if (permissions === undefined) {
    throw invalid('/api/me did not include the permissions', response);
  }
  return { principal, permissions: permissions.attributes };
}

/** `GET /api/collection-definitions/{name}`: the collection's fields, display field, read-only flag and checks. */
export async function fetchCollectionDefinition(
  client: ApiClient,
  name: string,
  options: Signal = {},
): Promise<CollectionSchema> {
  const path = `/api/collection-definitions/${encodeURIComponent(name)}` as const;
  const response = await client.get<JsonApiDocument<CollectionSchemaResource>>(path, signalOf(options));
  return response.data.data.attributes;
}

export type SettingScope = AdminSettingValue['scope'];

export interface NewSettingValue {
  readonly key: string;
  readonly scope: SettingScope;
  /** Exactly when `scope` is `tier`. */
  readonly tier?: string;
  readonly value: unknown;
}

/** `POST /api/admin/setting-values`: stores a value for a key at a scope (`409` `CONFLICT` with `meta.id` when one is stored). */
export async function createSettingValue(
  client: ApiClient,
  value: NewSettingValue,
  options: Signal = {},
): Promise<AdminSettingValueResource> {
  const attributes = {
    key: value.key,
    scope: value.scope,
    ...(value.tier === undefined ? {} : { tier: value.tier }),
    value: value.value,
  };
  const response = await client.post<JsonApiDocument<AdminSettingValueResource>>(
    '/api/admin/setting-values',
    { data: { type: 'setting-values', attributes } },
    signalOf(options),
  );
  return response.data.data;
}

/** `PATCH /api/admin/setting-values/{id}`: changes a stored value (only `value` is writable). */
export async function updateSettingValue(
  client: ApiClient,
  id: string,
  value: unknown,
  options: Signal = {},
): Promise<AdminSettingValueResource> {
  const response = await client.patch<JsonApiDocument<AdminSettingValueResource>>(
    `/api/admin/setting-values/${encodeURIComponent(id)}`,
    { data: { type: 'setting-values', id, attributes: { value } } },
    signalOf(options),
  );
  return response.data.data;
}

/** `DELETE /api/admin/setting-values/{id}`: the scope falls back to the next one in the chain. */
export async function deleteSettingValue(client: ApiClient, id: string, options: Signal = {}): Promise<void> {
  await client.delete(`/api/admin/setting-values/${encodeURIComponent(id)}`, signalOf(options));
}

export interface MetadataRevert {
  readonly type: 'metadata-reverts';
  readonly id: string;
  readonly attributes: { readonly version: number; readonly newVersion: number | null };
  readonly relationships: { readonly record: { readonly data: { readonly type: string; readonly id: string } } };
}

export interface RevertResult {
  readonly revert: MetadataRevert;
  /** The record after the revert, from `included`. */
  readonly record: RecordResource;
  /** Its new `ETag` (the included record's `meta.etag`), for the next `If-Match`. */
  readonly etag: string | null;
}

/** `POST /api/{collection}/{id}/_revert`: writes version `version`'s snapshot as an update (`201` `metadata-reverts`). */
export async function revertRecord(
  client: ApiClient,
  collection: string,
  id: string,
  version: number,
  options: Signal = {},
): Promise<RevertResult> {
  const response = await client.post<JsonApiDocument<MetadataRevert>>(
    `${recordPath(collection, id)}/_revert`,
    { data: { type: 'metadata-reverts', attributes: { version } } },
    signalOf(options),
  );
  const revert = response.data.data;
  const link = revert.relationships.record.data;
  const record = findIncluded(response.data, link.type, link.id) as
    | (RecordResource & { meta?: { etag?: unknown } })
    | undefined;
  if (record === undefined) {
    throw invalid('_revert did not include the record', response);
  }
  const etag = record.meta?.etag;
  return { revert, record, etag: typeof etag === 'string' ? etag : null };
}
