/**
 * From a list's conditions to the list grammar (spec p1/08), and the `_aggregate` read of its
 * group and lane totals (spec p2/03 → Aggregate contract; spec p2/28 C5).
 */
import {
  type ApiClient,
  type CollectionQuery,
  type CollectionSchemaField,
  FILTER_OPERATORS,
  type FilterOperator,
  isApiError,
  isFilterOperator,
  query,
} from '@kn/sdk';
import { recordKeys, useApi } from '@kn/sdk/react';
import { useQuery } from '@tanstack/react-query';
import { isQueryable } from '../fields.ts';
import type { Condition } from './state.ts';

export type Criteria = NonNullable<CollectionQuery['filter']>;

const LIST_OPERATORS: readonly string[] = ['in', 'containsAny', 'containsAll'];

/** The operators a field takes: its catalog type's (`operators`), else every short form. */
export function operatorsOf(field: CollectionSchemaField): FilterOperator[] {
  if (field.operators === undefined) {
    return [...FILTER_OPERATORS];
  }
  return field.operators.map((operator) => operator.name).filter(isFilterOperator);
}

/** True when an operator takes a list of strings. */
export function takesList(field: CollectionSchemaField | undefined, op: string): boolean {
  return (
    LIST_OPERATORS.includes(op) ||
    field?.operators?.find((operator) => operator.name === op)?.operand === 'string-array'
  );
}

/**
 * The query pairs of `conditions`, merged with `base`; null when one cannot be sent as written
 * (a field the caller cannot read or query, an operator its type refuses, an operand of the wrong
 * shape, or a field and operator given twice). The list then reads nothing (spec p2/28 C4).
 */
export function conditionCriteria(
  conditions: readonly Condition[],
  fields: readonly CollectionSchemaField[],
  base: Criteria = {},
): Criteria | null {
  const found: Record<string, Record<string, unknown>> = {};
  for (const condition of conditions) {
    const field = fields.find((candidate) => candidate.name === condition.field);
    if (field === undefined || !isFilterOperator(condition.op) || !isQueryable(field, condition.op)) {
      return null;
    }
    if (!operatorsOf(field).includes(condition.op)) {
      return null;
    }
    const list = takesList(field, condition.op);
    const value = condition.value;
    const usable = Array.isArray(value)
      ? list && value.length > 0 && (condition.op !== 'in' || value.every((item) => !item.includes(',')))
      : !list;
    if (!usable || found[field.name]?.[condition.op] !== undefined) {
      return null;
    }
    found[field.name] = { ...found[field.name], [condition.op]: value };
  }
  const merged: Record<string, Record<string, unknown>> = { ...(found as Record<string, Record<string, unknown>>) };
  // Last: a fixed filter wins over the user's on the same field and operator.
  for (const [name, operations] of Object.entries(base)) {
    merged[name] = { ...merged[name], ...operations };
  }
  return merged as Criteria;
}

/** A condition is complete when it names a field, an operator and a value. */
export function isComplete(condition: Condition): boolean {
  const { value } = condition;
  return (
    condition.field !== '' &&
    condition.op !== '' &&
    !(typeof value === 'string' && value.trim() === '') &&
    !(Array.isArray(value) && value.length === 0)
  );
}

export interface AggregateGroup {
  readonly key: Readonly<Record<string, unknown>>;
  readonly count: number;
  readonly sum?: Readonly<Record<string, number | string | null>>;
}

export type Aggregate =
  | { readonly status: 'ok'; readonly total: number; readonly groups: readonly AggregateGroup[] }
  /** `400` `AGGREGATE_TOO_LARGE`: more groups than `query.aggregate.max-groups`. */
  | { readonly status: 'too-large' };

/** `GET /api/<collection>/_aggregate` with the list's filters, `groupBy` and `sumOf`. */
export async function fetchAggregate(
  client: ApiClient,
  collection: string,
  filter: Criteria,
  groupBy: string,
  sumOf: readonly string[],
  signal?: AbortSignal,
): Promise<Aggregate> {
  const pairs = [
    ...query({ filter }),
    ['groupBy', groupBy] as const,
    ...(sumOf.length === 0 ? [] : [['sumOf', sumOf.join(',')] as const]),
  ];
  try {
    const response = await client.get<{
      readonly data: { readonly attributes: { readonly total: number; readonly groups: readonly AggregateGroup[] } };
    }>(`/api/${collection}/_aggregate`, { query: pairs, ...(signal === undefined ? {} : { signal }) });
    const { total, groups } = response.data.data.attributes;
    return { status: 'ok', total, groups };
  } catch (error) {
    if (isApiError(error) && error.code === 'AGGREGATE_TOO_LARGE') {
      return { status: 'too-large' };
    }
    throw error;
  }
}

/**
 * The aggregate of a list; null `groupBy` reads nothing. Its key is under the collection's list
 * keys, so a record write that refreshes the lists refreshes it too.
 */
export function useAggregate(
  collection: string,
  filter: Criteria | null,
  groupBy: string | null,
  sumOf: readonly string[],
) {
  const client = useApi();
  return useQuery({
    queryKey: [
      ...recordKeys.collection(client.slug, collection),
      'list',
      'aggregate',
      filter === null ? [] : query({ filter }),
      groupBy,
      sumOf,
    ],
    queryFn: ({ signal }) => fetchAggregate(client, collection, filter ?? {}, groupBy ?? '', sumOf, signal),
    enabled: filter !== null && groupBy !== null,
    retry: false,
  });
}

/** A group's key of `field` as the list compares it with a record's value. */
export function groupKey(value: unknown): string | null {
  return value === null || value === undefined
    ? null
    : typeof value === 'object'
      ? JSON.stringify(value)
      : String(value);
}
