/** Regenerate SDK core records from the vendored protocol config schemas. */
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { generateTypes } from '../packages/sdk/src/codegen/generate.ts';

const directory = new URL('../packages/sdk/src/schemas/core/', import.meta.url);
const output = new URL('../packages/sdk/src/generated/core.ts', import.meta.url);
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([key, item]) => [key, canonical(item)]),
    );
  }
  return value;
}
const inputs = await Promise.all(
  (await readdir(directory))
    .filter((name) => name.endsWith('.schema.json'))
    .map(async (name) => {
      const schema = JSON.parse(await readFile(new URL(name, directory), 'utf8')) as Record<string, unknown>;
      if (typeof schema['x-kn-type'] !== 'string') throw new Error(`Missing x-kn-type: ${name}`);
      return {
        name: schema['x-kn-type'],
        schema,
        schemaHash: createHash('sha256')
          .update(JSON.stringify(canonical(schema)))
          .digest('hex'),
      };
    }),
);
const generated = generateTypes(inputs, { core: true });
if (process.argv.includes('--check')) {
  if ((await readFile(output, 'utf8')) !== generated)
    throw new Error(`Stale ${fileURLToPath(output)}; run node scripts/sdk-core-types.ts`);
} else {
  await writeFile(output, generated);
}
