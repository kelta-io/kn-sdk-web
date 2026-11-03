import { describe, expect, it } from 'vitest';
import {
  type CollectionQuery,
  FILTER_OPERATORS,
  filterParam,
  isFilterOperator,
  pageParams,
  query,
  sortParam,
} from './query.ts';

describe('list grammar builders', () => {
  it('builds filter pairs, joining an in-list with commas', () => {
    expect(filterParam('name', 'icontains', 'abc')).toEqual(['filter[name][icontains]', 'abc']);
    expect(filterParam('active', 'eq', false)).toEqual(['filter[active][eq]', 'false']);
    expect(filterParam('id', 'in', ['a', 'b'])).toEqual(['filter[id][in]', 'a,b']);
  });

  it('builds sort and page pairs', () => {
    expect(sortParam('name')).toEqual(['sort', 'name']);
    expect(sortParam('name', true)).toEqual(['sort', '-name']);
    expect(pageParams(2)).toEqual([['page[number]', '2']]);
    expect(pageParams(1, 50)).toEqual([
      ['page[number]', '1'],
      ['page[size]', '50'],
    ]);
  });

  it("knows spec p1/08's short operators only", () => {
    expect(FILTER_OPERATORS).toHaveLength(17);
    expect(isFilterOperator('icontains')).toBe(true);
    expect(isFilterOperator('starts_with')).toBe(false);
    expect(isFilterOperator('between')).toBe(false);
  });
});

describe('typed collection queries', () => {
  it('writes filters, sorting, per-type fieldsets, paging, includes and implementation parameters', () => {
    expect(
      query<'ui-routes'>({
        filter: { name: { in: ['core.home', 'core.setup'] }, enabled: { eq: true } },
        sort: ['sortOrder', '-name'],
        page: { number: 2, size: 25 },
        fields: { 'ui-routes': ['name', 'target'], users: ['id'] },
        include: ['createdBy', 'createdBy.profile'],
        params: { confirmDestructive: true },
      }),
    ).toEqual([
      ['filter[name][in]', 'core.home,core.setup'],
      ['filter[enabled][eq]', 'true'],
      ['sort', 'sortOrder,-name'],
      ['page[number]', '2'],
      ['page[size]', '25'],
      ['fields[ui-routes]', 'name,target'],
      ['fields[users]', 'id'],
      ['include', 'createdBy,createdBy.profile'],
      ['confirmDestructive', 'true'],
    ]);
  });

  it('refuses comma-bearing in values, duplicate sorts, empty sorts and invalid paging', () => {
    expect(() => query({ filter: { name: { in: ['a,b'] } } })).toThrow('without commas');
    expect(() => query({ sort: ['name', '-name'] })).toThrow('Duplicate');
    expect(() => query({ sort: [] })).toThrow('at least one');
    for (const number of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])
      expect(() => query({ page: { number } })).toThrow('positive integers');
    expect(() => query({ page: { number: 1, size: 0 } })).toThrow('positive integers');
  });

  it('leaves page size to the server and permits empty sparse fields', () => {
    expect(query({ page: { number: 1 }, fields: { orders: [] } })).toEqual([
      ['page[number]', '1'],
      ['fields[orders]', ''],
    ]);
    expect(query()).toEqual([]);
  });

  it('rejects malformed fields, includes and reserved parameters before fetch', () => {
    expect(() => query({ sort: ['name,id'] })).toThrow('Invalid field');
    expect(() => query({ include: ['owner..profile'] })).toThrow('Invalid field');
    expect(() => query({ params: { filter: 'x' } })).toThrow('Reserved');
    expect(() => query({ params: { include: 'x' } })).toThrow('Reserved');
  });

  it('checks known collection field names and relationship roots at compile time', () => {
    // @ts-expect-error A generated collection does not have this attribute.
    query<'ui-routes'>({ filter: { missing: { eq: true } } });
    // @ts-expect-error Include paths must start at a relationship.
    query<'ui-routes'>({ include: ['name.profile'] });
    // @ts-expect-error Sparse fields use the included type's generated names.
    query<'ui-routes'>({ fields: { profiles: ['notAProfileField'] } });
    // @ts-expect-error in requires an array.
    const invalid: CollectionQuery<'ui-routes'> = { filter: { name: { in: 'x' } } };
    expect(invalid).toBeDefined();
  });
});

describe('many-string query operands', () => {
  it('encodes ordered equality and membership as JSON without splitting machine strings', () => {
    expect(query({ filter: { tags: { eq: ['z', 'a,b', '自由'], containsAny: [], containsAll: ['a,b'] } } })).toEqual([
      ['filter[tags][eq]', '["z","a,b","自由"]'],
      ['filter[tags][containsAny]', '[]'],
      ['filter[tags][containsAll]', '["a,b"]'],
    ]);
    expect(filterParam('tags', 'neq', ['a,b'])).toEqual(['filter[tags][neq]', '["a,b"]']);
    expect(query({ filter: { state: { eq: 'a,b' } } })).toEqual([['filter[state][eq]', 'a,b']]);
    expect(() => query({ filter: { tags: { containsAny: [3] as unknown as string[] } } })).toThrow(TypeError);
  });
});
