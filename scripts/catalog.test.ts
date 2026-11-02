/** K5 (spec p2/09): each committed `catalog.json` equals a fresh generation. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CATALOGS, canonicalPretty, catalogJson, sortedDeep } from './catalog.ts';

describe('catalog.json', () => {
  for (const catalog of CATALOGS) {
    it(`${catalog.path} is fresh`, () => {
      const committed = readFileSync(join(import.meta.dirname, '..', catalog.path), 'utf8');
      expect(committed, 'run `pnpm run catalog` and commit the file').toBe(catalogJson(catalog.descriptors));
    });

    it(`${catalog.path} lists its package's descriptors by key`, () => {
      const entries = JSON.parse(catalogJson(catalog.descriptors)) as { key: string; codeExport: { module: string } }[];
      const keys = entries.map((entry) => entry.key);
      expect(keys).toEqual([...keys].sort());
      expect(new Set(entries.map((entry) => entry.codeExport.module))).toEqual(new Set([catalog.module]));
    });
  }

  it('is in the canonical pretty form', () => {
    expect(canonicalPretty({ b: [{ d: 1, c: null }], a: 'x' })).toBe(
      '{\n  "a": "x",\n  "b": [\n    {\n      "c": null,\n      "d": 1\n    }\n  ]\n}\n',
    );
    expect(sortedDeep({ b: undefined, a: 1 })).toEqual({ a: 1 });
  });
});
