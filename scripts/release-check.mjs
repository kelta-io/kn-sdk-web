#!/usr/bin/env node
// The module UI SDK's release check (kn-dev spec p4/08 C23), run on each `sdk-web/v*` tag of the
// monorepo (root `.github/workflows/sdk-web-release-check.yml`, spec ops/monorepo D9):
// `@kn/shell-api` and `@kn/mfe-vite` build from the tag, their `package.json` versions equal the
// tag, and a scratch module installs them (with `@kn/ui`, `@kn/blocks`, `@kn/sdk` and
// `@kn/formula`) the way a module repo does and builds with `knModule`, then packs with
// `kn-module-pack`. Plain JavaScript, so it runs before anything is built.
//
//   node scripts/release-check.mjs <sdk-web/vX.Y.Z | vX.Y.Z>
//
// The packages are `workspace:*` dependencies of each other and of `@kn/protocol`, so the scratch
// module installs `pnpm pack` tarballs of them, with `workspace:*` rewritten to exact versions: what
// the SDK mirror export publishes (D9). Exit 0 when every step passes, 1 on a failure, 2 on usage.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const tag = args.length === 1 ? args[0].replace(/^sdk-web\//, '') : undefined;
if (tag === undefined || !/^v[0-9]+\.[0-9]+\.[0-9]+$/.test(tag)) {
  console.error('usage: node scripts/release-check.mjs <sdk-web/vX.Y.Z | vX.Y.Z>');
  process.exit(2);
}
const version = tag.slice(1);

const failures = [];
const step = (name, run) => {
  try {
    run();
    console.log(`ok   ${name}`);
  } catch (error) {
    failures.push(name);
    const output = [error?.stdout, error?.stderr].filter((text) => typeof text === 'string' && text !== '').join('\n');
    console.error(
      `FAIL ${name}: ${error instanceof Error ? error.message : String(error)}${output === '' ? '' : `\n${output}`}`,
    );
  }
};
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const run = (command, argv, cwd) =>
  execFileSync(command, argv, { cwd, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });

// 1. The versions.
const RELEASED = ['shell-api', 'mfe-vite'];
step(`the package versions equal ${tag}`, () => {
  for (const name of RELEASED) {
    const found = readJson(join(root, 'packages', name, 'package.json')).version;
    if (found !== version) {
      throw new Error(`packages/${name} is ${found}`);
    }
  }
});

// 2. Both build from the tag: @kn/mfe-vite's committed JavaScript is fresh and loads; @kn/shell-api's
// entries exist.
step('@kn/mfe-vite node/ is fresh', () => {
  run(process.execPath, [join(root, 'scripts/mfe-vite-node.ts')], root);
});
step('@kn/mfe-vite loads under Node', () => {
  const out = run(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `const m = await import(${JSON.stringify(join(root, 'packages/mfe-vite/node/index.js'))}); for (const n of ['knModule', 'packModule', 'knMfe', 'knShellHost', 'SHARED_SPECIFIERS']) if (!(n in m)) throw new Error(n); console.log('loaded');`,
    ],
    root,
  );
  if (!out.includes('loaded')) {
    throw new Error(out);
  }
});
step('@kn/shell-api has its three entries', () => {
  const { exports } = readJson(join(root, 'packages/shell-api/package.json'));
  for (const entry of ['.', './setup', './isolated']) {
    if (typeof exports[entry] !== 'string' || !existsSync(join(root, 'packages/shell-api', exports[entry]))) {
      throw new Error(`no ${entry}`);
    }
  }
});

// 3. A scratch module installs them and builds.
const scratch = mkdtempSync(join(tmpdir(), 'kn-release-check-'));
const workspace = readJson(join(root, 'package.json'));
const pin = (name) => {
  const found = workspace.devDependencies[name];
  if (typeof found !== 'string') {
    throw new Error(`the workspace pins no ${name}`);
  }
  return found;
};
// Every workspace package the scratch module reaches, packed once: the SDK's and @kn/protocol.
const PACKED = {
  '@kn/blocks': join(root, 'packages/blocks'),
  '@kn/formula': join(root, 'packages/formula'),
  '@kn/mfe-vite': join(root, 'packages/mfe-vite'),
  '@kn/protocol': join(root, '../kn-protocol/packages/protocol'),
  '@kn/sdk': join(root, 'packages/sdk'),
  '@kn/shell-api': join(root, 'packages/shell-api'),
  '@kn/ui': join(root, 'packages/ui'),
};
const tarballs = {};
step('pnpm pack rewrites workspace:* to exact versions', () => {
  const into = join(scratch, '.packs');
  mkdirSync(into, { recursive: true });
  for (const [name, dir] of Object.entries(PACKED)) {
    const out = run('pnpm', ['pack', '--json', '--pack-destination', into], dir);
    tarballs[name] = `file:${join(into, basename(JSON.parse(out.slice(out.indexOf('{'))).filename))}`;
  }
});
const spec = (name) => tarballs[`@kn/${name}`];

const FILES = {
  'package.json': `${JSON.stringify(
    {
      name: 'kn-release-check-module',
      private: true,
      type: 'module',
      // The workspace's pnpm (corepack), as a module repo pins its own.
      packageManager: workspace.packageManager,
      // A packed @kn/sdk depends on @kn/protocol by exact version, which no registry serves.
      pnpm: { overrides: tarballs },
      dependencies: {
        '@kn/blocks': spec('blocks'),
        '@kn/formula': spec('formula'),
        '@kn/mfe-vite': spec('mfe-vite'),
        '@kn/sdk': spec('sdk'),
        '@kn/shell-api': spec('shell-api'),
        '@kn/ui': spec('ui'),
        '@tanstack/react-query': pin('@tanstack/react-query'),
        react: pin('react'),
        'react-dom': pin('react-dom'),
        vite: pin('vite'),
      },
    },
    null,
    2,
  )}\n`,
  'vite.config.ts': [
    "import { knModule } from '@kn/mfe-vite';",
    '',
    'export default {',
    '  plugins: [',
    '    knModule({',
    "      id: 'release-check',",
    "      version: '1.0.0',",
    "      components: 'src/components.ts',",
    "      descriptors: 'src/descriptors',",
    "      outDir: 'module/ui',",
    "      componentsOut: 'module/package/records/components.json',",
    '    }),',
    '  ],',
    '};',
    '',
  ].join('\n'),
  'src/components.ts': [
    "import { registerComponent } from '@kn/shell-api';",
    "import { Card } from './Card.ts';",
    '',
    "export const card = registerComponent('release-check.card', Card);",
    '',
  ].join('\n'),
  'src/Card.ts': [
    "import type { ModuleComponentProps } from '@kn/shell-api';",
    "import { useWorkspace } from '@kn/shell-api';",
    "import { useT } from '@kn/ui';",
    "import { createElement } from 'react';",
    '',
    'export function Card({ testId }: ModuleComponentProps) {',
    '  const t = useT();',
    "  return createElement('p', { 'data-testid': testId }, t('module.release-check.card'), useWorkspace().name);",
    '}',
    '',
  ].join('\n'),
  'src/descriptors/card.json': `${JSON.stringify(
    {
      key: 'release-check.card',
      displayName: 'Card',
      description: 'The release check component.',
      category: 'modules',
      icon: null,
      version: '1.0.0',
      placements: ['view'],
      bundle: null,
      authorPermission: null,
      codeExport: null,
      propsSchema: { type: 'object', additionalProperties: false, properties: {} },
      events: [],
      slots: [],
      testIds: { root: null, parts: [] },
      a11y: { pattern: 'none', keyboard: [], notes: null },
    },
    null,
    2,
  )}\n`,
  'module/kn-module.src.json': `${JSON.stringify(
    {
      protocolVersion: 2,
      id: 'release-check',
      version: '1.0.0',
      name: 'Release check',
      tier: 'tenant',
      package: { path: 'kn-package.json' },
      ui: { manifest: { path: 'ui/ui-manifest.json' } },
    },
    null,
    2,
  )}\n`,
  'module/package/package.json': `${JSON.stringify({ formatVersion: 1, id: 'release-check', settingNamespaces: [] }, null, 2)}\n`,
};

try {
  for (const [path, text] of Object.entries(FILES)) {
    mkdirSync(dirname(join(scratch, path)), { recursive: true });
    writeFileSync(join(scratch, path), text);
  }
  step('a module installs the packed packages', () => {
    run('pnpm', ['install', '--ignore-workspace', '--config.minimum-release-age=0'], scratch);
  });
  const vite = join(scratch, 'node_modules/vite/bin/vite.js');
  step('it builds with knModule', () => {
    run(process.execPath, [vite, 'build'], scratch);
    const manifest = readJson(join(scratch, 'module/ui/ui-manifest.json'));
    if (manifest.name !== 'release-check' || manifest.exposes['release-check.card']?.kind !== 'block') {
      throw new Error(JSON.stringify(manifest));
    }
    for (const specifier of ['@kn/shell-api', '@kn/ui', 'react']) {
      if (manifest.shared[specifier] === undefined) {
        throw new Error(`no shared ${specifier}`);
      }
    }
    if (readJson(join(scratch, 'module/package/records/components.json')).records.length !== 1) {
      throw new Error('components.json');
    }
  });
  step('vite build -- --check passes on the fresh components.json', () => {
    // Vite refuses an unknown option before `--`; knModule reads `--check` after it.
    run(process.execPath, [vite, 'build', '--', '--check'], scratch);
  });
  step('kn-module-pack packs it', () => {
    run(join(scratch, 'node_modules/.bin/kn-module-pack'), ['module', 'out'], scratch);
    const manifest = readJson(join(scratch, 'out/kn-module.json'));
    if (
      !/^[0-9a-f]{64}$/.test(manifest.package?.sha256 ?? '') ||
      !/^[0-9a-f]{64}$/.test(manifest.ui?.manifest?.sha256 ?? '')
    ) {
      throw new Error(JSON.stringify(manifest));
    }
  });
} finally {
  rmSync(scratch, { recursive: true, force: true });
}

if (failures.length > 0) {
  console.error(`release check failed: ${failures.join('; ')}`);
  process.exit(1);
}
console.log(`release check passed for ${tag}`);
