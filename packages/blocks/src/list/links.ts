import { fieldValue, type JsonApiResource } from '@kn/sdk';
import type { RouteParams } from '../context.tsx';

/**
 * A row's link parameters (spec p2/34; kn-dev spec p3/12 C11): `collection` and `id`, then each
 * `rowParams` entry, a route parameter filled from a field of the row: an attribute, or a to-one
 * relationship's related id. It may fill `collection` and `id` too, for a list whose rows point at
 * another record (an approval's `collection` and `record`). An unset field fills `''`.
 */
export function rowLinkParams(
  collection: string,
  record: JsonApiResource,
  rowParams: Readonly<Record<string, string>> | undefined,
): RouteParams {
  const params: Record<string, string> = { collection, id: record.id };
  for (const [param, field] of Object.entries(rowParams ?? {})) {
    const value = fieldValue(record, field);
    params[param] = value === null || value === undefined ? '' : String(value);
  }
  return params;
}
