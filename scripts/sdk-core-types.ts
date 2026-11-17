/** Regenerate SDK core records from kn-protocol's config type schemas (read in place). */
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { generateTypes } from '../packages/sdk/src/codegen/generate.ts';
import { schemasFromDir } from '../packages/sdk/src/codegen/sources.ts';

const directory = new URL('../packages/sdk/src/schemas/core/', import.meta.url);
const output = new URL('../packages/sdk/src/generated/core.ts', import.meta.url);
const inputs = await schemasFromDir(fileURLToPath(directory));
const generated = generateTypes(inputs, { core: true });
if (process.argv.includes('--check')) {
  if ((await readFile(output, 'utf8')) !== generated)
    throw new Error(`Stale ${fileURLToPath(output)}; run node scripts/sdk-core-types.ts`);
} else {
  await writeFile(output, generated);
}
