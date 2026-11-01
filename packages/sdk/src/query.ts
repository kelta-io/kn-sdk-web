/**
 * Builders for spec p1/08's list grammar: `filter[<field>][<op>]=<value>` (filters AND),
 * `sort=<f>` / `sort=-<f>`, `page[number]`, `page[size]`. They build `[key, value]` pairs for
 * `ApiClient.get`'s `query`; nothing else reaches the query string.
 */
import type { FilterOperator } from './protocol.ts';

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
  return [`filter[${field}][${op}]`, Array.isArray(value) ? value.join(',') : String(value)];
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
