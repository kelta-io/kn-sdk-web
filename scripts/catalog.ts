/**
 * The generated catalogs (spec p2/09 → kn-sdk-web): `packages/ui/catalog.json` and
 * `packages/blocks/catalog.json`, each package's descriptors as a JSON array sorted by `key`, in
 * spec p2/08's canonical pretty form (keys sorted at every level, 2-space indent, LF, final
 * newline; equal to kn-protocol's `canonicalPretty`). Both are committed and ship in the git
 * dependency kn-shell installs; `catalog.test.ts` (K5) fails when one is stale.
 *
 *   pnpm run catalog                   # write both files
 *   node scripts/catalog.ts --check    # fail when one is stale (part of `pnpm run build`)
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DESCRIPTORS as BLOCKS } from '../packages/blocks/src/descriptors/index.ts';
import type { ComponentDescriptor } from '../packages/sdk/src/protocol.ts';
import { DESCRIPTORS as UI } from '../packages/ui/src/descriptors/index.ts';

export interface CatalogPackage {
  /** The package specifier, `codeExport.module` of its descriptors. */
  readonly module: '@kn/ui' | '@kn/blocks';
  /** The catalog file, relative to the repo root. */
  readonly path: string;
  readonly descriptors: readonly ComponentDescriptor[];
}

export const CATALOGS: readonly CatalogPackage[] = [
  { module: '@kn/ui', path: 'packages/ui/catalog.json', descriptors: UI },
  { module: '@kn/blocks', path: 'packages/blocks/catalog.json', descriptors: BLOCKS },
];

/** The value with every object's keys sorted (code point order), arrays kept in order. */
export function sortedDeep(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortedDeep);
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return Object.fromEntries(entries.map(([key, item]) => [key, sortedDeep(item)]));
  }
  return value;
}

/** Canonical pretty JSON: sorted keys, 2-space indent, `": "`, LF, a final newline. */
export function canonicalPretty(value: unknown): string {
  return `${JSON.stringify(sortedDeep(value), null, 2)}\n`;
}

/** A package's catalog file content: its descriptors sorted by `key`. */
export function catalogJson(descriptors: readonly ComponentDescriptor[]): string {
  return canonicalPretty([...descriptors].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)));
}

const root = `${join(import.meta.dirname, '..')}/`;

if (process.argv[1] === import.meta.filename) {
  const check = process.argv.includes('--check');
  for (const catalog of CATALOGS) {
    if (check) {
      if (readFileSync(`${root}${catalog.path}`, 'utf8') !== catalogJson(catalog.descriptors)) {
        console.error(`${catalog.path} is stale: run \`pnpm run catalog\` and commit it`);
        process.exitCode = 1;
      }
      continue;
    }
    writeFileSync(`${root}${catalog.path}`, catalogJson(catalog.descriptors));
    console.log(`wrote ${catalog.path} (${catalog.descriptors.length} components)`);
  }
}
