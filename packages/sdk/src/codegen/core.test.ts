import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import type { CollectionRecord, ComponentsCreate, ComponentsRecord, UiRoutesRecord } from '../index.ts';
import { CORE_SCHEMA_IDS } from '../index.ts';

// Assignment proves module augmentation selects the bundled record, rather than its fallback.
const registered: CollectionRecord<'ui-routes'> | undefined = undefined as UiRoutesRecord | undefined;
const components: ComponentsRecord | undefined = undefined;
const readOnly: ComponentsCreate extends never ? true : false = true;

describe('bundled core records', () => {
  it('matches generation from the vendored protocol schemas', () => {
    expect(() =>
      execFileSync(process.execPath, ['scripts/sdk-core-types.ts', '--check'], { cwd: process.cwd(), stdio: 'pipe' }),
    ).not.toThrow();
    expect(CORE_SCHEMA_IDS).toHaveLength(17);
    expect(CORE_SCHEMA_IDS).toContain(
      'https://schemas.kelta.io/kn-protocol/schemas/config/types/message-templates.v1.schema.json',
    );
    expect(readOnly).toBe(true);
    expect(registered).toBeUndefined();
    expect(components).toBeUndefined();
  });
});
