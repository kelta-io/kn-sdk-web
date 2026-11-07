/** K5 (spec p2/09): each committed `catalog.json` equals a fresh generation. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CATALOGS, COMPILED_VIEW_PATH, canonicalPretty, catalogJson, compiledViewJson, sortedDeep } from './catalog.ts';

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

describe('the view runtime table', () => {
  const compiled = readFileSync(join(process.cwd(), COMPILED_VIEW_PATH), 'utf8');

  it('is what the descriptors generate', () => {
    expect(compiled).toBe(compiledViewJson());
  });

  it('holds validation keywords only: no descriptions reach the end-user bundle', () => {
    // `description` is also a prop's name, whose value is its schema; the annotation is text.
    const annotations = (value: unknown): number =>
      Array.isArray(value)
        ? value.reduce<number>((total, item) => total + annotations(item), 0)
        : value !== null && typeof value === 'object'
          ? Object.entries(value).reduce<number>(
              (total, [key, item]) =>
                total + (key === 'description' && typeof item === 'string' ? 1 : annotations(item)),
              0,
            )
          : 0;
    expect(annotations(JSON.parse(compiled))).toBe(0);
    expect(compiled).not.toContain('propsSchema');
  });
});
