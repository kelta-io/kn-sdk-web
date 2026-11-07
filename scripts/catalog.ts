/**
 * The generated catalogs (spec p2/09 → kn-sdk-web): `packages/ui/catalog.json` and
 * `packages/blocks/catalog.json`, each package's descriptors as a JSON array sorted by `key`, in
 * spec p2/08's canonical pretty form (keys sorted at every level, 2-space indent, LF, final
 * newline; equal to kn-protocol's `canonicalPretty`). Both are committed and ship in the git
 * dependency kn-shell installs; `catalog.test.ts` (K5) fails when one is stale.
 *
 *   pnpm run catalog                   # write both files
 *   node scripts/catalog.ts --check    # fail when one is stale (part of `pnpm run build`)
 *
 * It also writes the view runtime's compiled table (`compiledViewJson`, spec p2/29).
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

/** The compiled table of the view runtime, relative to the repo root (spec p2/29 → Definition). */
export const COMPILED_VIEW_PATH = 'packages/blocks/src/view-runtime/compiled.json';

/** The keywords of the props dialect the runtime checks with; the rest is admin-tool data. */
const VALIDATION_KEYWORDS = new Set([
  'additionalProperties',
  'anyOf',
  'const',
  'default',
  'enum',
  'items',
  'maxItems',
  'maxLength',
  'maximum',
  'minItems',
  'minLength',
  'minimum',
  'pattern',
  'properties',
  'required',
  'type',
  'x-kn-bindable',
]);

function compiledSchema(schema: unknown): unknown {
  if (Array.isArray(schema)) {
    return schema.map(compiledSchema);
  }
  if (schema === null || typeof schema !== 'object') {
    return schema;
  }
  const kept = Object.entries(schema as Record<string, unknown>).filter(([name]) => VALIDATION_KEYWORDS.has(name));
  return Object.fromEntries(
    kept.map(([name, value]) => {
      if (name === 'properties') {
        const properties = Object.entries(value as Record<string, unknown>);
        return [name, Object.fromEntries(properties.map(([prop, inner]) => [prop, compiledSchema(inner)]))];
      }
      return [name, name === 'default' || name === 'enum' || name === 'const' ? value : compiledSchema(value)];
    }),
  );
}

/**
 * The view runtime's table: for each `view` component the key, version, bundle, slots, events and
 * the validation keywords of its props. Generated, so the runtime never ships a descriptor (K7).
 */
export function compiledViewJson(catalogs: readonly CatalogPackage[] = CATALOGS): string {
  const entries = catalogs
    .flatMap((catalog) => [...catalog.descriptors])
    .filter((descriptor) => descriptor.placements.includes('view'))
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
    .map((descriptor) => ({
      key: descriptor.key,
      version: descriptor.version,
      bundle: descriptor.bundle ?? null,
      props: compiledSchema(descriptor.propsSchema),
      slots: descriptor.slots.map((slot) => ({ name: slot.name, multiple: slot.multiple })),
      events: descriptor.events.map((event) => event.name),
    }));
  return canonicalPretty(entries);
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
  if (!check) {
    writeFileSync(`${root}${COMPILED_VIEW_PATH}`, compiledViewJson());
    console.log(`wrote ${COMPILED_VIEW_PATH}`);
  } else if (readFileSync(`${root}${COMPILED_VIEW_PATH}`, 'utf8') !== compiledViewJson()) {
    console.error(`${COMPILED_VIEW_PATH} is stale: run \`pnpm run catalog\` and commit it`);
    process.exitCode = 1;
  }
}
