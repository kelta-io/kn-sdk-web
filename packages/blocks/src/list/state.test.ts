import { describe, expect, it } from 'vitest';
import { effectiveState, isClean, nextSort, parseSort, parseUrl, viewName, writeUrl } from './state.ts';

const read =
  (query: Readonly<Record<string, string>>) =>
  (name: string): string | null =>
    query[name] ?? null;

describe('list URL state', () => {
  it('reads every parameter, and an empty view or group as an explicit none', () => {
    const state = parseUrl(
      read({
        view: '',
        filter: '[{"field":"stage","op":"in","value":["open","won"]}]',
        sort: 'stage,-amount,stage,1bad',
        page: '3',
        pageSize: '25',
        group: '',
        mode: 'kanban',
        cols: 'title,amount,title,bad-name',
      }),
    );
    expect(state).toEqual({
      view: null,
      filter: [{ field: 'stage', op: 'in', value: ['open', 'won'] }],
      sort: [
        { field: 'stage', direction: 'asc' },
        { field: 'amount', direction: 'desc' },
      ],
      page: 3,
      pageSize: 25,
      group: null,
      mode: 'kanban',
      cols: ['title', 'amount'],
    });
    expect(writeUrl(state)).toEqual({
      view: '',
      filter: '[{"field":"stage","op":"in","value":["open","won"]}]',
      sort: 'stage,-amount',
      page: '3',
      pageSize: '25',
      group: '',
      mode: 'kanban',
      cols: 'title,amount',
    });
  });

  it('marks a filter it cannot read and drops a malformed number or mode', () => {
    expect(parseUrl(read({ filter: '{"field":"x"}' })).filter).toBe('invalid');
    expect(parseUrl(read({ filter: '[{"field":"x","op":"eq","value":{}}]' })).filter).toBe('invalid');
    expect(parseUrl(read({ filter: '[1]' })).filter).toBe('invalid');
    expect(parseUrl(read({ page: '0', pageSize: '-5', mode: 'board', cols: ',' }))).toEqual({});
    expect(isClean(parseUrl(read({})))).toBe(true);
    expect(writeUrl({ filter: 'invalid', page: 1 })).toEqual({});
  });

  it('parses a sort and leaves repeated or malformed fields out', () => {
    expect(parseSort('-a,a,b_c')).toEqual([
      { field: 'a', direction: 'desc' },
      { field: 'b_c', direction: 'asc' },
    ]);
  });
});

describe('effectiveState', () => {
  const view = {
    columns: ['title'],
    filters: [{ field: 'stage', op: 'eq', value: 'open' }],
    sort: [{ field: 'amount', direction: 'desc' as const }],
    pageSize: 50,
    groupBy: 'stage',
    mode: 'gallery',
    modeConfig: { gallery: { imageField: 'coverUrl' } },
  };

  it('takes each member from the URL, then the view, then the defaults', () => {
    expect(effectiveState({}, view, { columns: ['x'], sort: [] }, undefined)).toEqual({
      columns: ['title'],
      filters: view.filters,
      sort: view.sort,
      page: 1,
      pageSize: 50,
      group: 'stage',
      mode: 'gallery',
      modeConfig: view.modeConfig,
    });
    const url = { cols: ['amount'], filter: [], sort: [], pageSize: 10, group: null, mode: 'table' as const };
    expect(effectiveState(url, view, {}, 'kanban')).toMatchObject({
      columns: ['amount'],
      filters: [],
      sort: [],
      pageSize: 10,
      group: null,
      mode: 'table',
    });
    expect(effectiveState({}, null, { columns: ['x'], sort: [{ field: 'x', direction: 'asc' }] }, undefined)).toEqual({
      columns: ['x'],
      filters: [],
      sort: [{ field: 'x', direction: 'asc' }],
      page: 1,
      pageSize: undefined,
      group: null,
      mode: 'table',
      modeConfig: {},
    });
  });

  it("prefers the user's mode choice to the view's mode", () => {
    expect(effectiveState({}, view, {}, 'kanban').mode).toBe('kanban');
    expect(effectiveState({}, { ...view, mode: 'nonsense' }, {}, undefined).mode).toBe('table');
  });
});

describe('nextSort', () => {
  const asc = (field: string) => ({ field, direction: 'asc' as const });
  const desc = (field: string) => ({ field, direction: 'desc' as const });

  it('replaces the sort on a click and flips the first level on a second', () => {
    expect(nextSort([asc('a'), asc('b')], 'b', false)).toEqual([asc('b')]);
    expect(nextSort([asc('a'), asc('b')], 'a', false)).toEqual([desc('a')]);
  });

  it('adds or flips a level with Shift, up to the limit', () => {
    expect(nextSort([asc('a')], 'b', true)).toEqual([asc('a'), asc('b')]);
    expect(nextSort([asc('a'), asc('b')], 'b', true)).toEqual([asc('a'), desc('b')]);
    expect(nextSort([asc('a'), asc('b')], 'c', true, 2)).toEqual([asc('a'), asc('b')]);
  });
});

describe('viewName', () => {
  it('slugs a display name and keeps it unique', () => {
    expect(viewName('Big deals!', [])).toBe('big-deals');
    expect(viewName('Big deals', ['big-deals', 'big-deals-2'])).toBe('big-deals-3');
    expect(viewName('2026 pipeline', [])).toBe('view-2026-pipeline');
    expect(viewName('!!!', [])).toBe('view');
  });
});
