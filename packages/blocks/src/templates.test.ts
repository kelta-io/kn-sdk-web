import { describe, expect, it } from 'vitest';
import { chooseVariants, localeCandidates, normalizeLocale, type TemplateVariant } from './templates.ts';

const variant = (key: string, locale: string): TemplateVariant => ({
  key,
  locale,
  name: `${key} ${locale}`,
  variables: {},
});

describe('the default-locale variant', () => {
  it("normalizes a tag as kn-notify compares it, and refuses one outside spec p2/07's grammar", () => {
    expect(normalizeLocale('de_CH')).toBe('de-ch');
    expect(normalizeLocale('EN')).toBe('en');
    for (const bad of ['', 'e', 'english', 'de-', 'de-x', 'Ka', 7, undefined]) {
      expect(normalizeLocale(bad)).toBeUndefined();
    }
  });

  it("looks up the tenant's default, its language, then the module's default, each once", () => {
    expect(localeCandidates('de_CH', 'en')).toEqual(['de-ch', 'de', 'en']);
    expect(localeCandidates('en_US', 'en')).toEqual(['en-us', 'en']);
    expect(localeCandidates('fr', 'fr')).toEqual(['fr']);
    expect(localeCandidates(undefined, 'en')).toEqual(['en']);
    expect(localeCandidates('bad tag', undefined)).toEqual([]);
  });

  it('chooses per key the first candidate a variant has, keys sorted', () => {
    const keys = chooseVariants(
      [variant('b', 'en'), variant('a', 'en'), variant('a', 'DE'), variant('c', 'fr')],
      ['de-ch', 'de', 'en'],
    );
    expect([...keys.keys()]).toEqual(['a', 'b', 'c']);
    expect(keys.get('a')?.locale).toBe('DE');
    expect(keys.get('b')?.locale).toBe('en');
    expect(keys.get('c')).toBeUndefined();
  });
});
