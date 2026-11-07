import type { UiMenuItems } from '@kn/sdk';
import { describe, expect, it } from 'vitest';
import { hasFavorite, toggled } from './favorites.ts';

const RECORDS = { route: 'core.app.records', params: { collection: 'accounts' } };

describe('favorites', () => {
  it('stores route and params only', () => {
    expect(toggled([], RECORDS)).toEqual([{ key: 'favorite-1', ...RECORDS }]);
  });

  it('omits empty params, so a route without parameters stays valid', () => {
    expect(toggled([], { route: 'core.app.home', params: {} })).toEqual([
      { key: 'favorite-1', route: 'core.app.home' },
    ]);
  });

  it('removes a link that is there, whatever the order of its params', () => {
    const link = { route: 'core.app.record', params: { collection: 'accounts', id: '1' } };
    const items = toggled([], link);
    expect(hasFavorite(items, { route: 'core.app.record', params: { id: '1', collection: 'accounts' } })).toBe(true);
    expect(toggled(items, link)).toEqual([]);
  });

  it('keeps keys unique after a removal', () => {
    const items: UiMenuItems = [{ key: 'favorite-2', route: 'a' }];
    expect(toggled(items, { route: 'b' })[1]?.key).toBe('favorite-3');
  });
});
