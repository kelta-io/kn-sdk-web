import { fieldValue, type JsonApiResource } from '@kn/sdk';
import type { RouteParams } from '../context.tsx';

/**
 * A row's link parameters (spec p2/34; kn-dev spec p3/12 C11): `collection` and `id`, then each
 * `rowParams` entry, a route parameter filled from a field of the row: an attribute, or a to-one
 * relationship's related id. It may fill `collection` and `id` too, for a list whose rows point at
 * another record (an approval's `collection` and `record`). An unset field fills `''`.
 *
 * The field name `id` is the row's own resource id (kn-dev spec p4/09 C7): JSON:API allows no
 * attribute or relationship of that name, so it shadows nothing; should a resource carry one
 * anyway, that field wins. So `{"id": "tenantModule", "letter": "id"}` links a child row to a
 * route under its parent: `id` from the relationship, `letter` from the row itself.
 */
export function rowLinkParams(
  collection: string,
  record: JsonApiResource,
  rowParams: Readonly<Record<string, string>> | undefined,
): RouteParams {
  const params: Record<string, string> = { collection, id: record.id };
  for (const [param, field] of Object.entries(rowParams ?? {})) {
    const own = fieldValue(record, field);
    const value = field === 'id' && (own === null || own === undefined) ? record.id : own;
    params[param] = value === null || value === undefined ? '' : String(value);
  }
  return params;
}
