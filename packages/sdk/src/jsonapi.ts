/**
 * JSON:API 1.1 documents as the record API serves them (spec p2/40 → Resources). A record's
 * reference fields, `createdBy` and `updatedBy` are relationships only (D6): read a field with
 * `fieldValue`, write one with `recordWrite` + `resourceBody`.
 */
import type {
  CollectionSchemaField,
  JsonApiDocumentPageMeta,
  JsonApiDocumentResource,
  RecordIdentifier,
  RecordListLinks,
  RecordResource,
} from './protocol.ts';
import type { AnyResource, CollectionRecord, Identifier, ToMany, ToOne } from './typed.ts';

export type JsonApiResource = RecordResource;
export type JsonApiPageMeta = JsonApiDocumentPageMeta;

/** A single-resource document: `data` and, where the route includes, `included`. */
export interface JsonApiDocument<T = RecordResource> {
  readonly jsonapi?: { readonly version: string };
  readonly data: T;
  readonly included?: readonly JsonApiDocumentResource[];
  readonly meta?: Readonly<Record<string, unknown>>;
}

/** A page of a collection: `meta.page` (D5) and the pagination links (path-absolute, D8). */
export interface JsonApiListDocument<T = RecordResource> {
  readonly jsonapi?: { readonly version: string };
  readonly data: readonly T[];
  readonly included?: readonly JsonApiDocumentResource[];
  readonly meta: { readonly page: JsonApiPageMeta; readonly [key: string]: unknown };
  readonly links: RecordListLinks;
}

/** What a record write sends: attribute values and reference targets (`null` clears one). */
export interface RecordWrite {
  readonly attributes: Readonly<Record<string, unknown>>;
  readonly relationships?: Readonly<Record<string, RecordIdentifier | null>>;
}

export interface ResourceBody {
  readonly data: {
    readonly type: string;
    readonly id?: string;
    readonly attributes: Readonly<Record<string, unknown>>;
    readonly relationships?: Readonly<Record<string, { readonly data: RecordIdentifier | null }>>;
  };
}

/**
 * The body of a create or update: `{data: {type, id?, attributes, relationships?}}`. A create
 * sends no `id` (the server makes it; a client id is `403`); an update sends the URL's `id`.
 */
export function resourceBody(type: string, write: RecordWrite, id?: string): ResourceBody {
  const relationships =
    write.relationships === undefined
      ? undefined
      : Object.fromEntries(Object.entries(write.relationships).map(([name, data]) => [name, { data }]));
  return {
    data: {
      type,
      ...(id === undefined ? {} : { id }),
      attributes: write.attributes,
      ...(relationships === undefined || Object.keys(relationships).length === 0 ? {} : { relationships }),
    },
  };
}

/**
 * Splits field values by the collection's fields: a reference field's value (the target id; any
 * other value, `null` or `''` included, clears it) becomes a relationship to its target; every other value stays an
 * attribute (spec p2/40 D6: a reference written as an attribute is `400`).
 */
export function recordWrite(
  fields: readonly Pick<CollectionSchemaField, 'name' | 'reference'>[],
  values: Readonly<Record<string, unknown>>,
): RecordWrite {
  const targets = new Map(
    fields.flatMap((field) => (field.reference === undefined ? [] : [[field.name, field.reference.target] as const])),
  );
  const attributes: Record<string, unknown> = {};
  const relationships: Record<string, RecordIdentifier | null> = {};
  for (const [name, value] of Object.entries(values)) {
    const target = targets.get(name);
    if (target === undefined) {
      attributes[name] = value;
    } else {
      relationships[name] = typeof value === 'string' && value !== '' ? { type: target, id: value } : null;
    }
  }
  return Object.keys(relationships).length === 0 ? { attributes } : { attributes, relationships };
}

/**
 * The value of a field of a record: its attribute, or for a to-one relationship (a reference,
 * `createdBy`, `updatedBy`) the target's id, `null` when unset. `undefined` when the record has
 * neither (a sparse fieldset left it out).
 */
export function fieldValue(record: Pick<RecordResource, 'attributes' | 'relationships'>, name: string): unknown {
  if (Object.hasOwn(record.attributes, name)) {
    return record.attributes[name];
  }
  const relationship = record.relationships?.[name];
  if (relationship === undefined || !('data' in relationship) || Array.isArray(relationship.data)) {
    return undefined;
  }
  return relationship.data?.id ?? null;
}

/**
 * A record's `ETag` from its served `updatedAt` (kn-protocol `openapi/core/records.yaml` → `ETag`:
 * `"` + unpadded base64url of `updatedAt` + `"`), for an `If-Match` from a list row, which carries
 * no `ETag` of its own. A write with it is refused `409` `STALE_WRITE` when the row changed since.
 */
export function etagOf(updatedAt: string): string {
  let binary = '';
  for (const byte of new TextEncoder().encode(updatedAt)) {
    binary += String.fromCharCode(byte);
  }
  return `"${btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')}"`;
}

/** The resource `{type, id}` of a document's `included`, or `undefined`. */
export function findIncluded<T = JsonApiDocumentResource>(
  document: { readonly included?: readonly JsonApiDocumentResource[] | undefined },
  type: string,
  id: string,
): T | undefined {
  return document.included?.find((resource) => resource.type === type && resource.id === id) as T | undefined;
}

/** The path of a collection or of one record of it. */
export function recordPath(collection: string, id?: string): `/api/${string}` {
  return id === undefined ? `/api/${collection}` : `/api/${collection}/${encodeURIComponent(id)}`;
}

/** An identifier for relationship writes; the literal target type is retained. */
export function ref<T extends string>(type: T, id: string): Identifier<T> {
  return { type, id };
}
interface IndexedDocument {
  readonly data: AnyResource | readonly AnyResource[] | null;
  readonly included?: readonly AnyResource[];
}
/** Index primary and included resources by type, then ID; delimiters cannot collide. */
export function includedIndex(document: IndexedDocument): Map<string, Map<string, AnyResource>> {
  const index = new Map<string, Map<string, AnyResource>>();
  const primary = document.data === null ? [] : Array.isArray(document.data) ? document.data : [document.data];
  // Prefer primary data if a document repeats a resource in included.
  for (const resource of [...(document.included ?? []), ...primary]) {
    let records = index.get(resource.type);
    if (records === undefined) {
      records = new Map();
      index.set(resource.type, records);
    }
    records.set(resource.id, resource);
  }
  return index;
}
type RelatedResource<R> =
  R extends ToMany<infer T>
    ? readonly CollectionRecord<T>[] | undefined
    : R extends ToOne<infer T>
      ? CollectionRecord<T> | undefined
      : AnyResource | readonly AnyResource[] | undefined;
/** Resolve linkage using this document only; absent, null or incomplete linkage is undefined. */
export function related<R extends AnyResource, K extends Extract<keyof R['relationships'], string>>(
  document: IndexedDocument,
  resource: R,
  name: K,
): RelatedResource<R['relationships'][K]> {
  const relationship = (resource.relationships as Readonly<Record<string, ToOne | ToMany | undefined>>)[name];
  const data = relationship?.data;
  if (data === undefined || data === null) return undefined as RelatedResource<R['relationships'][K]>;
  const index = includedIndex(document);
  const lookup = (identifier: Identifier) => index.get(identifier.type)?.get(identifier.id);
  if (Array.isArray(data)) {
    const resources = data.map(lookup);
    return (resources.some((item) => item === undefined) ? undefined : resources) as RelatedResource<
      R['relationships'][K]
    >;
  }
  return lookup(data as Identifier) as RelatedResource<R['relationships'][K]>;
}
