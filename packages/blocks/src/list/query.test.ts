import { describe, expect, it } from 'vitest';
import { DEALS, field } from '../testing/fixtures.ts';
import { conditionCriteria, groupKey, isComplete, operatorsOf, takesList } from './query.ts';

const fields = DEALS.fields;

describe('conditionCriteria', () => {
  it('ANDs the conditions and lets a fixed filter win on its field and operator', () => {
    expect(
      conditionCriteria(
        [
          { field: 'stage', op: 'in', value: ['open', 'won'] },
          { field: 'amount', op: 'gt', value: 5 },
          { field: 'title', op: 'eq', value: 'A' },
        ],
        fields,
        { title: { eq: 'B' } },
      ),
    ).toEqual({ stage: { in: ['open', 'won'] }, amount: { gt: 5 }, title: { eq: 'B' } });
  });

  it('refuses what cannot be sent as written', () => {
    const refused = [
      [{ field: 'gone', op: 'eq', value: 'x' }],
      [{ field: 'title', op: 'nope', value: 'x' }],
      [{ field: 'stage', op: 'in', value: 'open' }],
      [{ field: 'stage', op: 'eq', value: ['open'] }],
      [{ field: 'stage', op: 'in', value: [] }],
      [{ field: 'stage', op: 'in', value: ['a,b'] }],
      [
        { field: 'title', op: 'eq', value: 'a' },
        { field: 'title', op: 'eq', value: 'b' },
      ],
    ];
    for (const conditions of refused) {
      expect(conditionCriteria(conditions, fields), JSON.stringify(conditions)).toBeNull();
    }
  });

  it("refuses an operator the field's type does not list", () => {
    const narrow = field('code', 'STRING', { operators: [{ name: 'eq', operand: 'string' }] });
    expect(operatorsOf(narrow)).toEqual(['eq']);
    expect(conditionCriteria([{ field: 'code', op: 'gt', value: 'x' }], [narrow])).toBeNull();
  });
});

describe('condition helpers', () => {
  it('knows list operators and complete conditions', () => {
    expect(takesList(undefined, 'in')).toBe(true);
    expect(takesList(undefined, 'eq')).toBe(false);
    expect(isComplete({ field: 'a', op: 'eq', value: ' ' })).toBe(false);
    expect(isComplete({ field: 'a', op: 'in', value: [] })).toBe(false);
    expect(isComplete({ field: 'a', op: 'isnull', value: false })).toBe(true);
  });

  it('keys a group by its value', () => {
    expect(groupKey(null)).toBeNull();
    expect(groupKey(undefined)).toBeNull();
    expect(groupKey(3)).toBe('3');
    expect(groupKey(['a'])).toBe('["a"]');
  });
});
