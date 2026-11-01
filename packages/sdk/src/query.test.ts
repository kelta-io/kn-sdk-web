import { describe, expect, it } from 'vitest';
import { FILTER_OPERATORS, filterParam, isFilterOperator, pageParams, sortParam } from './query.ts';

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
    expect(FILTER_OPERATORS).toHaveLength(15);
    expect(isFilterOperator('icontains')).toBe(true);
    expect(isFilterOperator('starts_with')).toBe(false);
    expect(isFilterOperator('between')).toBe(false);
  });
});
