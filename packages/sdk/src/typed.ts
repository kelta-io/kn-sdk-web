/** JSON:API record types shared by the client and schema generator (spec p2/10). */
import type { RecordResource } from './protocol.ts';
export type JsonValue = null | boolean | number | string | readonly JsonValue[] | { readonly [key: string]: JsonValue };
export interface Identifier<T extends string = string> {
  readonly type: T;
  readonly id: string;
}
export interface ToOne<T extends string = string> {
  readonly data: Identifier<T> | null;
}
export interface ToMany<T extends string = string> {
  readonly data: readonly Identifier<T>[];
}
export interface ResourceObject<
  T extends string = string,
  A extends object = Readonly<Record<string, JsonValue>>,
  R extends object = Readonly<Record<string, ToOne | ToMany>>,
> extends Identifier<T> {
  /** Resource metadata is the generated wire contract, including per-field formula diagnostics. */
  readonly meta?: RecordResource['meta'];
  readonly attributes: A;
  readonly relationships: R;
  readonly links?: Readonly<Record<string, string | null>>;
}
/** Generated modules augment this registry; unknown collections retain untyped records. */
// biome-ignore lint/suspicious/noEmptyInterface: declaration merging is the generated collection registry.
export interface CollectionTypes {}
export type CollectionRecord<C extends string> = C extends keyof CollectionTypes
  ? CollectionTypes[C] extends { record: infer R }
    ? R
    : ResourceObject<C>
  : ResourceObject<C>;

export type Links = Readonly<Record<string, string | null>>;
export interface PageMeta {
  readonly number: number;
  readonly size: number;
  readonly total: number;
  readonly totalPages: number;
  readonly requestedSize?: number;
  readonly clamped?: boolean;
}
export type AnyResource = ResourceObject<string, object, object>;
export interface ResourceDocument<R extends AnyResource = ResourceObject> {
  readonly data: R;
  readonly included?: readonly AnyResource[];
  readonly links?: Links;
  readonly meta?: Readonly<Record<string, unknown>>;
}
export interface CollectionDocument<R extends AnyResource = ResourceObject> {
  readonly data: readonly R[];
  readonly included?: readonly AnyResource[];
  readonly links: Links & Readonly<Record<'self' | 'first' | 'last' | 'prev' | 'next', string | null>>;
  readonly meta: { readonly page: PageMeta; readonly [key: string]: unknown };
}
