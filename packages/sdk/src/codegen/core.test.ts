import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { CollectionRecord, ComponentsCreate, ComponentsRecord, UiRoutesRecord } from '../index.ts';
import { CORE_SCHEMA_IDS } from '../index.ts';
import { generateTypes } from './generate.ts';
import { schemasFromDir } from './sources.ts';

// Assignment proves module augmentation selects the bundled record, rather than its fallback.
const registered: CollectionRecord<'ui-routes'> | undefined = undefined as UiRoutesRecord | undefined;
const components: ComponentsRecord | undefined = undefined;
const readOnly: ComponentsCreate extends never ? true : false = true;

const vendored = join(process.cwd(), 'packages/sdk/src/schemas/core');
const typeId = (type: string) => `https://schemas.kelta.io/kn-protocol/schemas/config/types/${type}.v1.schema.json`;

describe('bundled core records', () => {
  it('matches generation from the protocol config type schemas, read in place', () => {
    expect(() =>
      execFileSync(process.execPath, ['scripts/sdk-core-types.ts', '--check'], { cwd: process.cwd(), stdio: 'pipe' }),
    ).not.toThrow();
    expect(CORE_SCHEMA_IDS).toHaveLength(33);
    expect(CORE_SCHEMA_IDS).toContain(typeId('message-templates'));
    expect(readOnly).toBe(true);
    expect(registered).toBeUndefined();
    expect(components).toBeUndefined();
  });

  // kn-core v0.48.0 serves these Phase 3 config types on /api/collection-definitions; an SDK
  // without them refused the server ("This server serves …; upgrade @kn/sdk", spec p2/10 G10).
  it.each([
    'approval-processes',
    'credential-types',
    'credentials',
    'flow-tools',
    'flows',
    'job-types',
    'scheduled-jobs',
    'trigger-types',
  ])('knows the core config type %s', (type) => {
    expect(CORE_SCHEMA_IDS).toContain(typeId(type));
  });

  // kn-core v0.56.0 serves the Phase 4 config type member-quotas (kn-dev spec p4/13); kn-sdk-web
  // 4836d66 lacked it, so `kn-sdk-node`'s CLI stage failed the Phase 4 gate with "upgrade @kn/sdk".
  // user-entitlements is a data collection: core serves it with no `$id` and no package, so it is
  // generated like a tenant's collection and needs no entry here.
  it.each(['member-quotas'])('knows the Phase 4 core config type %s', (type) => {
    expect(CORE_SCHEMA_IDS).toContain(typeId(type));
  });

  it('generates a core data collection such as user-entitlements instead of refusing it', () => {
    const generated = generateTypes([
      {
        name: 'user-entitlements',
        schemaHash: 'sha256:0',
        schema: {
          type: 'object',
          additionalProperties: false,
          properties: { planCode: { type: 'string' } },
          'x-kn-type': 'user-entitlements',
        },
      },
    ]);
    expect(generated).toContain('export interface UserEntitlements');
  });

  it('generates nothing and refuses nothing over every core schema of kn-protocol, as the CLI reads them', async () => {
    const inputs = await schemasFromDir(vendored);
    expect(inputs).toHaveLength(CORE_SCHEMA_IDS.length);
    expect(inputs.map((input) => input.schema.$id).sort()).toEqual([...CORE_SCHEMA_IDS].sort());
    expect(inputs.every((input) => input.schema['x-kn-package'] === 'core')).toBe(true);
    const generated = generateTypes(inputs);
    expect(generated).toContain('export {};');
    expect(generated).not.toContain('export interface');
  });
});
