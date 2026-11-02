/** JSON:API record types shared by the client and schema generator (spec p2/10). */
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
