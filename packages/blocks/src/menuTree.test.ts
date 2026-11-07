import type { UiMenuItems } from '@kn/sdk';
import { describe, expect, it } from 'vitest';
import { canIndent, collectionParams, errorPlace, indent, move, newItem, outdent, routeParams } from './menuTree.ts';

const TREE: UiMenuItems = [
  { key: 'home', route: 'core.app.home' },
  { key: 'crm', label: 'CRM', children: [{ key: 'a', route: 'x' }] },
  { key: 'tail', route: 'y' },
];

describe('menuTree', () => {
  it('moves among siblings and stops at the ends', () => {
    expect(move(TREE, [0], 1).map((item) => item.key)).toEqual(['crm', 'home', 'tail']);
    expect(move(TREE, [0], -1)).toEqual(TREE);
  });

  it('indents into the group above, and outdents right after it', () => {
    expect(canIndent(TREE, [2])).toBe(true);
    expect(canIndent(TREE, [1])).toBe(false);
    const nested = indent(TREE, [2]);
    expect(nested.map((item) => item.key)).toEqual(['home', 'crm']);
    expect(nested[1]?.children?.map((item) => item.key)).toEqual(['a', 'tail']);
    expect(outdent(nested, [1, 1])).toEqual(TREE);
  });

  it('never reuses a key of a nested item', () => {
    const tree: UiMenuItems = [{ key: 'g', label: 'G', children: [{ key: 'item-2', route: 'x' }] }];
    expect(newItem(tree, 'link').key).toBe('item-3');
  });

  it('reads the route parameters', () => {
    expect(routeParams('/app/o/:collection/:id')).toEqual(['collection', 'id']);
  });

  it('finds a collection parameter through the descriptor, with no name hardcoded', () => {
    const components = new Map([
      ['block', { propsSchema: { properties: { source: { 'x-kn-ref': { type: 'collections' } }, id: {} } } }],
    ]);
    const route = { target: { ref: 'block', params: { source: { $route: 'thing' }, id: { $route: 'id' } } } };
    expect([...collectionParams(route, components)]).toEqual(['thing']);
  });

  it('places an error at its item', () => {
    expect(errorPlace('/data/attributes/items/3/key')).toBe('3');
    expect(errorPlace('/data/attributes/items/3/children/1/route')).toBe('3.1');
    expect(errorPlace('/data/attributes/items')).toBe('');
    expect(errorPlace('/data/attributes/name')).toBeNull();
  });
});
