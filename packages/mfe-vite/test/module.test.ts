// @vitest-environment node
// knModule (kn-dev spec p4/08 C21, Annex E): a fixture module builds `ui/` and
// `package/records/components.json`; M1–M9 each fail a variant of it.
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { build } from 'vite';
import { afterAll, describe, expect, it } from 'vitest';
import { registerComponent } from '../../shell-api/src/index.ts';
import { canonicalPretty, knModule, type ModuleBundleManifest } from '../src/module.ts';
import surface from '../src/module-surface.json' with { type: 'json' };

// Under the repo's `build/` (ignored), so `react` resolves from the workspace's node_modules.
const BASE = resolve(import.meta.dirname, '../../../build');
mkdirSync(BASE, { recursive: true });
const scratch = mkdtempSync(join(BASE, 'kn-module-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const PLAN_CARD = {
  key: 'acc-example.plan-card',
  displayName: 'Plan card',
  description: 'Shows a plan.',
  category: 'modules',
  icon: null,
  version: '1.0.0',
  placements: ['view', 'slot'],
  bundle: null,
  authorPermission: null,
  codeExport: null,
  propsSchema: {
    type: 'object',
    additionalProperties: false,
    properties: { plan: { type: 'string', maxLength: 80, title: 'Plan', description: 'The plan name.' } },
  },
  events: [],
  slots: [],
  testIds: { root: null, parts: [] },
  a11y: { pattern: 'none', keyboard: [], notes: null },
};

const RESEND = {
  ...PLAN_CARD,
  key: 'acc-example.resend',
  displayName: 'Resend',
  description: 'Sends the plan again.',
  placements: ['record-action'],
  propsSchema: { type: 'object', additionalProperties: false, properties: {} },
};

const FILES: Readonly<Record<string, string>> = {
  'src/components.ts': [
    "import { registerComponent } from '@kn/shell-api';",
    "import { PlanCard } from './PlanCard.ts';",
    "import { resendAction } from './resend.ts';",
    '',
    "export const planCard = registerComponent('acc-example.plan-card', PlanCard);",
    "export const resend = registerComponent('acc-example.resend', resendAction);",
    'export type Unused = string;',
    '',
  ].join('\n'),
  'src/PlanCard.ts': [
    "import { useT } from '@kn/ui';",
    "import { createElement, useState } from 'react';",
    '',
    'export function PlanCard({ testId, props }: { testId: string; props: Record<string, unknown> }) {',
    '  const t = useT();',
    '  const [open] = useState(false);',
    "  return createElement('div', { 'data-testid': testId }, t(String(props.plan)), String(open));",
    '}',
    '',
  ].join('\n'),
  'src/resend.ts': [
    "import { createElement } from 'react';",
    '',
    "const Dialog = () => createElement('p', null, 'resend');",
    "export const resendAction = { key: 'acc-example.resend', labelKey: 'module.acc-example.resend', Dialog };",
    '',
  ].join('\n'),
  'src/descriptors/plan-card.json': JSON.stringify(PLAN_CARD, null, 2),
  'src/descriptors/resend.json': JSON.stringify(RESEND, null, 2),
};

let count = 0;

/** A copy of the fixture with `changes` (a path → its text, or null to delete it). */
function fixture(changes: Readonly<Record<string, string | null>> = {}): string {
  count += 1;
  const dir = join(scratch, `m${count}`);
  for (const [path, text] of Object.entries({ ...FILES, ...changes })) {
    if (text !== null) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), text);
    }
  }
  return dir;
}

async function buildModule(dir: string, check = false): Promise<void> {
  await build({
    configFile: false,
    logLevel: 'silent',
    root: dir,
    plugins: [
      knModule({
        id: 'acc-example',
        version: '1.1.0',
        components: 'src/components.ts',
        descriptors: 'src/descriptors',
        outDir: 'dist/ui',
        componentsOut: 'package/records/components.json',
        check,
      }),
    ],
  });
}

const descriptor = (changes: Record<string, unknown>): string => JSON.stringify({ ...PLAN_CARD, ...changes });

describe('knModule', { timeout: 30_000 }, () => {
  it('builds ui/ and package/records/components.json from one source', async () => {
    const dir = fixture();
    await buildModule(dir);
    const text = readFileSync(join(dir, 'dist/ui/ui-manifest.json'), 'utf8');
    const manifest = JSON.parse(text) as ModuleBundleManifest;
    expect(manifest.name).toBe('acc-example');
    expect(manifest.version).toBe('1.1.0');
    const range = `^${surface.specifiers.react.version.split('.').slice(0, 2).join('.')}`;
    expect(manifest.shared).toEqual({
      '@kn/shell-api': { range: '^1.0', imports: ['registerComponent'] },
      '@kn/ui': { range: '^1.0', imports: ['useT'] },
      react: { range, imports: ['createElement', 'useState'] },
    });
    const plan = manifest.exposes['acc-example.plan-card'];
    expect(plan).toMatchObject({ kind: 'block', export: 'planCard' });
    expect(manifest.exposes['acc-example.resend']).toMatchObject({
      kind: 'action',
      export: 'resend',
      file: plan?.file,
    });
    expect(plan?.file).toMatch(/^assets\/components-[A-Za-z0-9_-]+\.js$/);
    for (const [file, hash] of Object.entries(manifest.files)) {
      expect(hash).toBe(
        `sha256-${createHash('sha256')
          .update(readFileSync(join(dir, 'dist/ui', file)))
          .digest('base64')}`,
      );
    }
    expect(readdirSync(join(dir, 'dist/ui/assets')).map((name) => `assets/${name}`)).toEqual(
      Object.keys(manifest.files),
    );
    // Canonical pretty: sorted keys, two spaces, a final newline.
    expect(text).toBe(canonicalPretty(manifest));
    expect(Object.keys(manifest)).toEqual(['exposes', 'files', 'name', 'shared', 'version']);
    const records = readFileSync(join(dir, 'package/records/components.json'), 'utf8');
    const parsed = JSON.parse(records) as { collection: string; records: { key: string }[] };
    expect(parsed.collection).toBe('components');
    expect(parsed.records.map((record) => record.key)).toEqual(['acc-example.plan-card', 'acc-example.resend']);
    expect(records).toBe(canonicalPretty({ collection: 'components', records: [PLAN_CARD, RESEND] }));
  });

  it('no chunk holds "propsSchema"', async () => {
    const dir = fixture();
    await buildModule(dir);
    for (const name of readdirSync(join(dir, 'dist/ui/assets'))) {
      expect(readFileSync(join(dir, 'dist/ui/assets', name), 'utf8')).not.toContain('propsSchema');
    }
  });

  it('--check passes on a fresh components.json and fails on a stale or missing one (M9)', async () => {
    const dir = fixture();
    await buildModule(dir);
    await expect(buildModule(dir, true)).resolves.toBeUndefined();
    const file = join(dir, 'package/records/components.json');
    writeFileSync(file, readFileSync(file, 'utf8').replace('Plan card', 'Old plan card'));
    await expect(buildModule(dir, true)).rejects.toThrow(/M9: .*stale/);
    rmSync(file);
    await expect(buildModule(dir, true)).rejects.toThrow(/M9: .*missing/);
  });

  it.each([
    [
      'M1',
      'an export that is not a registration',
      { 'src/components.ts': `${FILES['src/components.ts']}export function helper() {}\n` },
    ],
    [
      'M1',
      'a re-export',
      { 'src/components.ts': `${FILES['src/components.ts']}export { PlanCard } from './PlanCard.ts';\n` },
    ],
    [
      'M1',
      'a key that is not a literal',
      {
        'src/components.ts': (FILES['src/components.ts'] ?? '').replace(
          "'acc-example.resend'",
          "`acc-example.${'resend'}`",
        ),
      },
    ],
    [
      'M1',
      'registerComponent from elsewhere',
      { 'src/components.ts': (FILES['src/components.ts'] ?? '').replace("'@kn/shell-api'", "'./register.ts'") },
    ],
    [
      'M2',
      'a key outside the module id',
      {
        'src/components.ts': (FILES['src/components.ts'] ?? '').replace("'acc-example.resend'", "'other.resend'"),
        'src/descriptors/resend.json': JSON.stringify({ ...RESEND, key: 'other.resend' }),
      },
    ],
    [
      'M2',
      'a key registered twice',
      {
        'src/components.ts': (FILES['src/components.ts'] ?? '').replace(
          "'acc-example.resend'",
          "'acc-example.plan-card'",
        ),
      },
    ],
    ['M3', 'a registration with no descriptor', { 'src/descriptors/resend.json': null }],
    [
      'M3',
      'a descriptor with no registration',
      { 'src/descriptors/extra.json': descriptor({ key: 'acc-example.extra' }) },
    ],
    [
      'M4',
      'a descriptor off component.v1',
      { 'src/descriptors/plan-card.json': descriptor({ displayName: undefined, version: 'one' }) },
    ],
    [
      'M4',
      'a codeExport',
      { 'src/descriptors/plan-card.json': descriptor({ codeExport: { module: '@kn/blocks', name: 'PlanCard' } }) },
    ],
    ['M4', 'a route placement', { 'src/descriptors/plan-card.json': descriptor({ placements: ['route'] }) }],
    [
      'M4',
      'record-action with another placement',
      { 'src/descriptors/resend.json': JSON.stringify({ ...RESEND, placements: ['record-action', 'view'] }) },
    ],
    ['M4', 'no placement', { 'src/descriptors/plan-card.json': descriptor({ placements: [] }) }],
    [
      'M5',
      'a name off the surface',
      { 'src/resend.ts': `import { lazy } from 'react';\n${FILES['src/resend.ts']}console.log(lazy);\n` },
    ],
    [
      'M5',
      'a shared specifier off the surface',
      {
        'src/resend.ts': `import { createRoot } from 'react-dom/client';\n${FILES['src/resend.ts']}console.log(createRoot);\n`,
      },
    ],
    [
      'M6',
      'a bundled copy of a shared package',
      {
        'src/resend.ts': `import { jsxDEV } from 'react/jsx-dev-runtime';\n${FILES['src/resend.ts']}console.log(jsxDEV);\n`,
      },
    ],
    [
      'M7',
      'a dynamic import()',
      { 'src/resend.ts': `${FILES['src/resend.ts']}console.log(() => import('./PlanCard.ts'));\n` },
    ],
    [
      'M7',
      'a namespace import of a shared specifier',
      { 'src/resend.ts': `import * as R from 'react';\n${FILES['src/resend.ts']}console.log(R);\n` },
    ],
    [
      'M8',
      'a descriptor imported by code',
      {
        'src/resend.ts': `import card from './descriptors/plan-card.json';\n${FILES['src/resend.ts']}console.log(card);\n`,
      },
    ],
  ])('%s fails the build: %s', async (check, _name, changes) => {
    await expect(buildModule(fixture(changes))).rejects.toThrow(new RegExp(`knModule ${check}: `));
  });

  it('refuses a reserved or malformed module id', () => {
    for (const id of ['kn', 'core', 'shell', 'tenant', 'label', 'Bad_Id']) {
      expect(() =>
        knModule({ id, version: '1.0.0', components: 'c.ts', descriptors: 'd', outDir: 'o', componentsOut: 'p.json' }),
      ).toThrow(/not a module id/);
    }
  });
});

describe('registerComponent', () => {
  it('freezes its result and rejects a value of the wrong kind', () => {
    const block = registerComponent('acc-example.plan-card', () => null);
    expect(Object.isFrozen(block)).toBe(true);
    expect(block.kind).toBe('block');
    expect(() => registerComponent('acc-example.plan-card', { key: 'acc-example.plan-card' } as never)).toThrow(
      TypeError,
    );
  });
});
