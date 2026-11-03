/**
 * Builders for spec p1/08's list grammar: `filter[<field>][<op>]=<value>` (filters AND),
 * `sort=<f>` / `sort=-<f>`, `page[number]`, `page[size]`. They build `[key, value]` pairs for
 * `ApiClient.get`'s `query`; nothing else reaches the query string.
 */
import type { FilterOperator } from './protocol.ts';
import type { CollectionRecord, CollectionTypes } from './typed.ts';

export type QueryPair = readonly [string, string];

/** Spec p1/08 R13's operators, short forms only. */
export const FILTER_OPERATORS: readonly FilterOperator[] = [
  'eq',
  'neq',
  'gt',
  'gte',
  'lt',
  'lte',
  'isnull',
  'contains',
  'containsAny',
  'containsAll',
  'starts',
  'ends',
  'icontains',
  'istarts',
  'iends',
  'ieq',
  'in',
];

export function isFilterOperator(value: string): value is FilterOperator {
  return (FILTER_OPERATORS as readonly string[]).includes(value);
}

/** `filter[<field>][<op>]=<value>`; an `in` list joins its values with commas (R15). */
export function filterParam(
  field: string,
  op: FilterOperator,
  value: string | number | boolean | readonly string[],
): QueryPair {
  return [
    `filter[${field}][${op}]`,
    Array.isArray(value) ? (op === 'in' ? value.join(',') : JSON.stringify(value)) : String(value),
  ];
}

/** `sort=<field>`, or `sort=-<field>` when `desc`. */
export function sortParam(field: string, desc = false): QueryPair {
  return ['sort', desc ? `-${field}` : field];
}

/** `page[number]` and, only when given, `page[size]` (else the server's `query.page-size.default`). */
export function pageParams(number: number, size?: number): QueryPair[] {
  const pairs: QueryPair[] = [['page[number]', String(number)]];
  if (size !== undefined) {
    pairs.push(['page[size]', String(size)]);
  }
  return pairs;
}

/** Fields available on a record, including JSON:API identity and audit relationships. */
export type CollectionField<C extends string> =
  CollectionRecord<C> extends {
    attributes: infer A;
    relationships: infer R;
  }
    ? Extract<keyof A | keyof R, string> | 'id'
    : string;
export type CollectionRelationship<C extends string> =
  CollectionRecord<C> extends {
    relationships: infer R;
  }
    ? Extract<keyof R, string>
    : string;
type Scalar = string | number | boolean;
type FilterValue = Partial<
  Record<Exclude<FilterOperator, 'in' | 'eq' | 'neq' | 'containsAny' | 'containsAll'>, Scalar>
> & {
  readonly in?: readonly Scalar[];
  readonly eq?: Scalar | readonly string[];
  readonly neq?: Scalar | readonly string[];
  readonly containsAny?: readonly string[];
  readonly containsAll?: readonly string[];
};
type Fieldsets<C extends string> = Readonly<Record<string, readonly string[]>> & {
  readonly [K in keyof CollectionTypes | C]?: readonly CollectionField<K>[];
};
export interface CollectionQuery<C extends string = string> {
  readonly filter?: Partial<Record<CollectionField<C>, FilterValue>>;
  readonly sort?: readonly (CollectionField<C> | `-${CollectionField<C>}`)[];
  readonly page?: { readonly number: number; readonly size?: number };
  readonly fields?: Fieldsets<C>;
  readonly include?: readonly (CollectionRelationship<C> | `${CollectionRelationship<C>}.${string}`)[];
  readonly params?: Readonly<Record<string, Scalar>>;
}

/** Construct JSON:API query pairs; invalid grammar fails before a request is sent. */
export function query<C extends string = string>(input: CollectionQuery<C> = {}): QueryPair[] {
  const pairs: QueryPair[] = [];
  const field = (value: string): void => {
    if (!/^[a-zA-Z][a-zA-Z0-9_]*$/.test(value)) throw new TypeError(`Invalid field: ${value}`);
  };
  for (const [name, operations] of Object.entries(input.filter ?? {})) {
    field(name);
    for (const [operator, value] of Object.entries(operations ?? {})) {
      if (!isFilterOperator(operator)) throw new TypeError(`Invalid filter operator: ${operator}`);
      if (operator === 'in') {
        if (!Array.isArray(value) || value.length === 0 || value.some((item) => String(item).includes(',')))
          throw new TypeError('An in filter requires a nonempty array of values without commas');
        pairs.push([`filter[${name}][in]`, value.join(',')]);
      } else if (
        operator === 'containsAny' ||
        operator === 'containsAll' ||
        ((operator === 'eq' || operator === 'neq') && Array.isArray(value))
      ) {
        if (!Array.isArray(value) || value.some((item) => typeof item !== 'string'))
          throw new TypeError(`Invalid string array for ${operator}`);
        pairs.push([`filter[${name}][${operator}]`, JSON.stringify(value)]);
      } else {
        if (Array.isArray(value) || !['string', 'number', 'boolean'].includes(typeof value))
          throw new TypeError(`Invalid value for ${operator}`);
        pairs.push([`filter[${name}][${operator}]`, String(value)]);
      }
    }
  }
  if (input.sort !== undefined) {
    if (input.sort.length === 0) throw new TypeError('Sort requires at least one field');
    const seen = new Set<string>();
    for (const key of input.sort) {
      const name = key.startsWith('-') ? key.slice(1) : key;
      field(name);
      if (seen.has(name)) throw new TypeError(`Duplicate sort field: ${name}`);
      seen.add(name);
    }
    pairs.push(['sort', input.sort.join(',')]);
  }
  if (input.page !== undefined) {
    for (const value of [input.page.number, input.page.size]) {
      if (value !== undefined && (!Number.isSafeInteger(value) || value <= 0))
        throw new TypeError('Page number and size must be positive integers');
    }
    pairs.push(...pageParams(input.page.number, input.page.size));
  }
  for (const [type, names] of Object.entries(input.fields ?? {})) {
    if (!/^[a-z][a-z0-9_-]*$/.test(type)) throw new TypeError(`Invalid collection: ${type}`);
    for (const name of names ?? []) field(name);
    pairs.push([`fields[${type}]`, (names ?? []).join(',')]);
  }
  if (input.include !== undefined && input.include.length > 0) {
    for (const path of input.include) for (const segment of path.split('.')) field(segment);
    pairs.push(['include', input.include.join(',')]);
  }
  for (const [name, value] of Object.entries(input.params ?? {})) {
    if (!/[^a-z]/.test(name)) throw new TypeError(`Reserved query parameter: ${name}`);
    pairs.push([name, String(value)]);
  }
  return pairs;
}
