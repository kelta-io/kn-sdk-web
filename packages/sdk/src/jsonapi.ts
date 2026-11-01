import type { RecordListDocument, RecordResource } from './protocol.ts';

export type JsonApiResource = RecordResource;
export type JsonApiListDocument = RecordListDocument;

export interface JsonApiDocument<T = RecordResource> {
  readonly data: T;
}

/** The body of a create or update: `{data: {type, id?, attributes}}`. */
export function resourceBody(
  collection: string,
  attributes: Readonly<Record<string, unknown>>,
  id?: string,
): { data: { type: string; id?: string; attributes: Readonly<Record<string, unknown>> } } {
  return { data: { type: collection, ...(id === undefined ? {} : { id }), attributes } };
}

/** The path of a collection or of one record of it. */
export function recordPath(collection: string, id?: string): `/api/${string}` {
  return id === undefined ? `/api/${collection}` : `/api/${collection}/${encodeURIComponent(id)}`;
}
