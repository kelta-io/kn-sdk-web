import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ApiClient } from '../http/client.ts';
import { fetchAllPages } from '../pages.ts';
import { canonicalJson } from './canonical.ts';
import type { CollectionSchemaInput } from './generate.ts';

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
/** All collection definitions, keeping the caller-specific schema hashes supplied by core. */
export async function schemasFromApi(client: ApiClient): Promise<CollectionSchemaInput[]> {
  const rows = await fetchAllPages<{ attributes?: unknown }>(client, '/api/collection-definitions', [
    ['fields[collection-definitions]', 'name,schema,schemaHash'],
  ]);
  return rows.map((row) => {
    const attributes = row.attributes;
    if (
      !object(attributes) ||
      typeof attributes.name !== 'string' ||
      !object(attributes.schema) ||
      typeof attributes.schemaHash !== 'string'
    )
      throw new TypeError('Invalid collection definition schema');
    return { name: attributes.name, schema: attributes.schema, schemaHash: attributes.schemaHash };
  });
}
/** Read all schema documents in one directory; filenames never become collection names. */
export async function schemasFromDir(directory: string): Promise<CollectionSchemaInput[]> {
  const names = (await readdir(directory)).filter((name) => name.endsWith('.schema.json')).sort();
  return Promise.all(
    names.map(async (name) => {
      const source = await readFile(join(directory, name), 'utf8');
      const schema: unknown = JSON.parse(source);
      if (!object(schema) || typeof schema['x-kn-type'] !== 'string')
        throw new TypeError(`Missing x-kn-type in ${name}`);
      return {
        name: schema['x-kn-type'],
        schema,
        schemaHash: createHash('sha256').update(canonicalJson(source)).digest('hex'),
      };
    }),
  );
}
