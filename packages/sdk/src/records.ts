import type { ApiClient, ApiResponse } from './http/client.ts';
import { recordPath, resourceBody } from './jsonapi.ts';
import { fetchAllByKey, MAX_PAGES } from './pages.ts';
import { type CollectionField, type CollectionQuery, query } from './query.ts';
import type {
  AnyResource,
  CollectionDocument,
  CollectionRecord,
  CollectionTypes,
  Identifier,
  JsonValue,
  ResourceDocument,
  ResourceObject,
} from './typed.ts';

type RecordFor<C extends string> = CollectionRecord<C> extends AnyResource ? CollectionRecord<C> : ResourceObject<C>;
interface UntypedWrite {
  readonly attributes?: Readonly<Record<string, JsonValue>>;
  readonly relationships?: Readonly<Record<string, Identifier | null>>;
}
export type CollectionCreate<C extends string> = C extends keyof CollectionTypes
  ? CollectionTypes[C] extends { create: infer W }
    ? W
    : UntypedWrite
  : UntypedWrite;
export type CollectionUpdate<C extends string> = C extends keyof CollectionTypes
  ? CollectionTypes[C] extends { update: infer W }
    ? W
    : UntypedWrite
  : UntypedWrite;
type Select<R extends AnyResource, Names> = Omit<R, 'attributes' | 'relationships'> & {
  readonly attributes: Pick<R['attributes'], Extract<Names, keyof R['attributes']>>;
  readonly relationships: Pick<R['relationships'], Extract<Names, keyof R['relationships']>>;
};
export type SelectedRecord<C extends string, Q> = Q extends { readonly fields: infer F }
  ? C extends keyof F
    ? F[C] extends readonly (infer N)[]
      ? Select<RecordFor<C>, N>
      : RecordFor<C>
    : RecordFor<C>
  : RecordFor<C>;
export interface RecordResult<D extends { readonly data: unknown }> extends Omit<ApiResponse<D>, 'data'> {
  readonly document: D;
  readonly data: D['data'];
  readonly etag: string | null;
}
export type RecordReadOptions<C extends string> = Pick<CollectionQuery<C>, 'fields' | 'include'> & {
  readonly signal?: AbortSignal;
};
type ReadOptions<C extends string> = RecordReadOptions<C>;
type WriteOptions<C extends string> = Pick<CollectionQuery<C>, 'include'> & { readonly ifMatch?: string };
function result<D extends { readonly data: unknown }>(response: ApiResponse<D>): RecordResult<D> {
  return { ...response, document: response.data, data: response.data.data };
}
function body(name: string, input: unknown, id?: string) {
  const write = input as UntypedWrite;
  return resourceBody(
    name,
    {
      attributes: write.attributes ?? {},
      ...(write.relationships === undefined ? {} : { relationships: write.relationships }),
    },
    id,
  );
}

/** One record API for generated and unknown collections (spec p2/10). */
export function records<C extends string>(client: ApiClient, name: C) {
  if (!/^[a-z][a-z0-9_-]*$/.test(name)) throw new TypeError('Invalid collection name');
  const path = recordPath(name);
  return {
    async list<const Q extends CollectionQuery<C> = CollectionQuery<C>>(
      options?: Q,
      request: { readonly signal?: AbortSignal } = {},
    ) {
      return result(
        await client.get<CollectionDocument<SelectedRecord<C, Q>>>(path, { query: query<C>(options), ...request }),
      );
    },
    async get<const Q extends ReadOptions<C> = ReadOptions<C>>(id: string, options?: Q) {
      return result(
        await client.get<ResourceDocument<SelectedRecord<C, Q>>>(recordPath(name, id), {
          ...(options?.signal === undefined ? {} : { signal: options.signal }),
          query: query<C>({
            ...(options?.include === undefined ? {} : { include: options.include }),
            ...(options?.fields === undefined ? {} : { fields: options.fields }),
          }),
        }),
      );
    },
    async create(input: CollectionCreate<C>, options: Pick<CollectionQuery<C>, 'include'> = {}) {
      return result(
        await client.post<ResourceDocument<RecordFor<C>>>(path, body(name, input), {
          query: query<C>(options.include === undefined ? {} : { include: options.include }),
        }),
      );
    },
    async update(id: string, input: CollectionUpdate<C>, options: WriteOptions<C> = {}) {
      return result(
        await client.patch<ResourceDocument<RecordFor<C>>>(recordPath(name, id), body(name, input, id), {
          query: query<C>(options.include === undefined ? {} : { include: options.include }),
          ...(options.ifMatch === undefined ? {} : { ifMatch: options.ifMatch }),
        }),
      );
    },
    async delete(
      id: string,
      options: { readonly ifMatch?: string; readonly confirmDestructive?: boolean } = {},
    ): Promise<void> {
      await client.delete(recordPath(name, id), {
        ...(options.ifMatch === undefined ? {} : { ifMatch: options.ifMatch }),
        ...(options.confirmDestructive === true ? { query: query({ params: { confirmDestructive: true } }) } : {}),
      });
    },
    async *pages<const Q extends CollectionQuery<C> = CollectionQuery<C>>(options?: Q) {
      type Document = CollectionDocument<SelectedRecord<C, Q>>;
      let response = await client.get<Document>(path, { query: query<C>(options) });
      for (let page = 1; ; page += 1) {
        yield result(response);
        const next = response.data.links.next;
        if (!next || page >= MAX_PAGES) return;
        response = await client.getLink<Document>(next);
      }
    },
    async allByKey(key: CollectionField<C>, filters: NonNullable<CollectionQuery<C>['filter']> = {}) {
      query<C>({ sort: [key] }); // Validate the key before delegating keyset paging.
      return fetchAllByKey<RecordFor<C>>(client, path, key, query<C>({ filter: filters }));
    },
  };
}
