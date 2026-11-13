// @vitest-environment node
// knModule({isolated: true}) (kn-dev spec p4/14 C19, §6 C19): an isolated build bundles every
// import (`shared: {}`, no bare import left), writes one entry per expose that calls `serve`,
// and fails the build on I1–I5 as on the checks it keeps from spec p4/08 (M1–M4, M7–M9).
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { build, parseAst } from 'vite';
import { afterAll, describe, expect, it } from 'vitest';
import { knModule, type ModuleBundleManifest } from '../src/module.ts';

// Under the repo's `build/` (ignored), so `react` resolves from the workspace's node_modules.
const BASE = resolve(import.meta.dirname, '../../../build');
mkdirSync(BASE, { recursive: true });
const scratch = mkdtempSync(join(BASE, 'kn-isolated-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const ISOLATED_API = resolve(import.meta.dirname, '../../shell-api/src/isolated/index.ts');

const CHART = {
  key: 'acc-example.chart',
  displayName: 'Chart',
  description: 'Shows a series.',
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
    properties: { label: { type: 'string', maxLength: 80, title: 'Label', description: 'The label.' } },
  },
  events: [{ name: 'selected', description: 'A point was picked.', payloadSchema: null }],
  slots: [],
  testIds: { root: null, parts: [] },
  a11y: { pattern: 'none', keyboard: [], notes: null },
};

const SUMMARY = { ...CHART, key: 'acc-example.summary', displayName: 'Summary', description: 'Sums a series.' };

const FILES: Readonly<Record<string, string>> = {
  'src/components.ts': [
    "import { registerComponent } from '@kn/shell-api/isolated';",
    "import { Chart, Summary } from './Chart.ts';",
    '',
    "export const chart = registerComponent('acc-example.chart', Chart);",
    "export const summary = registerComponent('acc-example.summary', Summary);",
    '',
  ].join('\n'),
  'src/Chart.ts': [
    "import { useBridge, useModuleContext, type IsolatedComponentProps } from '@kn/shell-api/isolated';",
    "import { createElement, useState } from 'react';",
    '',
    'export function Chart({ testId, props }: IsolatedComponentProps<{ label?: string }>) {',
    '  const bridge = useBridge();',
    '  const { t } = useModuleContext();',
    '  const [n] = useState(0);',
    "  return createElement('p', { 'data-testid': testId, onClick: () => bridge.call({ method: 'GET', path: '/series' }) }, t(String(props.label)), n);",
    '}',
    '',
    'export function Summary({ testId }: IsolatedComponentProps) {',
    "  return createElement('p', { 'data-testid': testId }, 'sum');",
    '}',
    '',
  ].join('\n'),
  'src/descriptors/chart.json': JSON.stringify(CHART, null, 2),
  'src/descriptors/summary.json': JSON.stringify(SUMMARY, null, 2),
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
    // The scratch module sits outside the workspace's packages: point the one SDK import at its source.
    resolve: { alias: { '@kn/shell-api/isolated': ISOLATED_API } },
    plugins: [
      knModule({
        id: 'acc-example',
        version: '1.0.0',
        components: 'src/components.ts',
        descriptors: 'src/descriptors',
        outDir: 'dist/ui',
        componentsOut: 'package/records/components.json',
        check,
        isolated: true,
      }),
    ],
  });
}

const descriptor = (base: Record<string, unknown>, changes: Record<string, unknown>): string =>
  JSON.stringify({ ...base, ...changes });

const records = (collection: string, rows: unknown[]): string => JSON.stringify({ collection, records: rows });

const view = (nodes: unknown[]) => ({
  name: 'acc-example.home',
  displayName: 'Home',
  definition: { schemaVersion: 1, nodes },
});

const node = (changes: Record<string, unknown> = {}) => ({
  kind: 'component',
  id: 'n1',
  type: 'acc-example.chart',
  componentVersion: '1.0.0',
  props: { label: 'literal' },
  slots: {},
  events: {},
  ...changes,
});

/** Every import and export-from source of `code`. */
function importSources(code: string): string[] {
  const program = parseAst(code) as unknown as { body: { type: string; source?: { value?: unknown } | null }[] };
  return program.body
    .filter((statement) => statement.source !== undefined && statement.source !== null)
    .map((statement) => String(statement.source?.value));
}

describe('knModule({isolated: true})', { timeout: 60_000 }, () => {
  it('shares nothing, writes one entry per expose that calls serve, and pins every file', async () => {
    const dir = fixture();
    await buildModule(dir);
    const manifest = JSON.parse(readFileSync(join(dir, 'dist/ui/ui-manifest.json'), 'utf8')) as ModuleBundleManifest;
    expect(manifest.shared).toEqual({});
    expect(Object.keys(manifest.exposes)).toEqual(['acc-example.chart', 'acc-example.summary']);
    const chart = manifest.exposes['acc-example.chart'];
    const summary = manifest.exposes['acc-example.summary'];
    expect(chart).toMatchObject({ kind: 'block', export: 'chart' });
    expect(summary).toMatchObject({ kind: 'block', export: 'summary' });
    expect(chart?.file).toMatch(/^assets\/acc-example-chart-[A-Za-z0-9_-]+\.js$/);
    expect(summary?.file).toMatch(/^assets\/acc-example-summary-[A-Za-z0-9_-]+\.js$/);
    expect(chart?.file).not.toBe(summary?.file);
    const files = readdirSync(join(dir, 'dist/ui/assets')).map((name) => `assets/${name}`);
    expect(Object.keys(manifest.files)).toEqual(files);
    for (const file of files) {
      const code = readFileSync(join(dir, 'dist/ui', file), 'utf8');
      expect(manifest.files[file]).toBe(`sha256-${createHash('sha256').update(code).digest('base64')}`);
      // No bare import remains: every source is a relative path to another file of the bundle.
      for (const source of importSources(code)) {
        expect(source).toMatch(/^\.\/[A-Za-z0-9_.-]+\.js$/);
        expect(files).toContain(`assets/${source.slice(2)}`);
      }
      expect(code).not.toContain('propsSchema');
    }
    for (const expose of [chart, summary]) {
      for (const file of expose?.imports ?? []) {
        expect(files).toContain(file);
      }
    }
    // The entry calls serve with its own component (React is bundled: its source is in a chunk).
    const all = files.map((file) => readFileSync(join(dir, 'dist/ui', file), 'utf8')).join('\n');
    expect(all).toContain('kn-module-root');
    expect(all).toContain('react.element');
    const recordsText = readFileSync(join(dir, 'package/records/components.json'), 'utf8');
    expect(JSON.parse(recordsText).records.map((row: { key: string }) => row.key)).toEqual([
      'acc-example.chart',
      'acc-example.summary',
    ]);
  });

  it('passes literals and $message in a packaged view, and another module block', async () => {
    const dir = fixture({
      'package/records/ui-views.json': records('ui-views', [
        view([
          node({ props: { label: { $message: 'module.acc-example.title' } } }),
          node({
            id: 'n2',
            type: 'kn.text',
            props: { value: { $source: 'rows', path: ['data'] } },
            events: { click: ['go'] },
          }),
        ]),
      ]),
      'package/records/ui-slot-assignments.json': records('ui-slot-assignments', [
        {
          name: 'acc-example.rail',
          slot: 'detail.rail',
          target: { kind: 'component', ref: 'acc-example.chart', params: { label: 'x' } },
        },
      ]),
    });
    await expect(buildModule(dir)).resolves.toBeUndefined();
  });

  it.each([
    [
      'M1',
      'registerComponent from the shell root',
      {
        'src/components.ts': (FILES['src/components.ts'] ?? '').replace("'@kn/shell-api/isolated'", "'@kn/shell-api'"),
      },
    ],
    [
      'M2',
      'a key outside the module id',
      {
        'src/components.ts': (FILES['src/components.ts'] ?? '').replace("'acc-example.summary'", "'other.summary'"),
        'src/descriptors/summary.json': descriptor(SUMMARY, { key: 'other.summary' }),
      },
    ],
    ['M3', 'a registration with no descriptor', { 'src/descriptors/summary.json': null }],
    ['M4', 'a descriptor off component.v1', { 'src/descriptors/chart.json': descriptor(CHART, { version: 'one' }) }],
    [
      'M7',
      'a dynamic import()',
      {
        'src/Chart.ts': `${FILES['src/Chart.ts']}console.log(() => import('./components.ts'));\n`,
      },
    ],
    [
      'M8',
      'a descriptor imported by code',
      {
        'src/Chart.ts': `import card from './descriptors/chart.json';\n${FILES['src/Chart.ts']}console.log(card);\n`,
      },
    ],
    ['I1', 'an action', { 'src/descriptors/summary.json': descriptor(SUMMARY, { placements: ['record-action'] }) }],
    [
      'I2',
      'a record-action placement beside a block one',
      {
        'src/descriptors/summary.json': descriptor(SUMMARY, { placements: ['view', 'record-action'] }),
      },
    ],
    [
      'I3',
      'a block with slots',
      {
        'src/descriptors/chart.json': descriptor(CHART, {
          slots: [{ name: 'children', description: 'The body.', multiple: false }],
        }),
      },
    ],
    [
      'I5',
      'a packaged view binding a source into its block',
      {
        'package/records/ui-views.json': records('ui-views', [
          view([node({ props: { label: { $source: 'rows', path: ['data', 0] } } })]),
        ]),
      },
    ],
    [
      'I5',
      'a packaged view binding state deep in a prop',
      {
        'package/records/ui-views.json': records('ui-views', [
          view([node({ props: { label: { list: [{ $state: 'x' }] } } })]),
        ]),
      },
    ],
    [
      'I5',
      'a packaged view binding a route param in a nested slot',
      {
        'package/records/ui-views.json': records('ui-views', [
          view([
            node({
              id: 'outer',
              type: 'kn.section',
              props: {},
              slots: { body: [node({ props: { label: { $route: 'id' } } })] },
            }),
          ]),
        ]),
      },
    ],
    [
      'I5',
      'a packaged view binding a formula',
      {
        'package/records/ui-views.json': records('ui-views', [view([node({ props: { label: { $formula: '1+1' } } })])]),
      },
    ],
    [
      'I5',
      'a packaged view wiring its event',
      {
        'package/records/ui-views.json': records('ui-views', [view([node({ events: { selected: ['save'] } })])]),
      },
    ],
    [
      'I5',
      'a packaged slot assignment binding a route param',
      {
        'package/records/ui-slot-assignments.json': records('ui-slot-assignments', [
          {
            name: 'acc-example.rail',
            slot: 'detail.rail',
            target: { kind: 'component', ref: 'acc-example.chart', params: { label: { $route: 'id' } } },
          },
        ]),
      },
    ],
  ])('%s fails the build: %s', async (check, _name, changes) => {
    await expect(buildModule(fixture(changes))).rejects.toThrow(new RegExp(`knModule ${check}: `));
  });

  it('names the I5 binding by its row and pointer', async () => {
    const dir = fixture({
      'package/records/ui-views.json': records('ui-views', [
        view([node({ props: { label: { $source: 'rows', path: [] } } })]),
      ]),
    });
    await expect(buildModule(dir)).rejects.toThrow(
      'knModule I5: acc-example.chart: the ui-views row acc-example.home binds data into its props at /definition/nodes/0/props/label/$source',
    );
  });

  it('--check compares the components records (M9)', async () => {
    const dir = fixture();
    await buildModule(dir);
    await expect(buildModule(dir, true)).resolves.toBeUndefined();
    rmSync(join(dir, 'package/records/components.json'));
    await expect(buildModule(dir, true)).rejects.toThrow(/M9: .*missing/);
  });
});
