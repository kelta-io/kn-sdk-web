import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';

it('keeps the committed formula Node output byte-fresh', () => {
  execFileSync(process.execPath, ['scripts/formula-node-package.ts', '--check'], { cwd: process.cwd(), stdio: 'pipe' });
}, 60_000);

it('packs the exact formula asset with a Node24 entry, no React peer and DOM-free declarations', async () => {
  const root = process.cwd();
  const temporary = await mkdtemp(join(tmpdir(), 'kn-formula-installed-'));
  try {
    const packed = JSON.parse(
      execFileSync(
        'npm',
        [
          'pack',
          join(root, 'packages/formula'),
          '--json',
          '--ignore-scripts',
          '--offline',
          '--cache',
          join(temporary, 'cache'),
          '--pack-destination',
          temporary,
        ],
        { cwd: temporary, encoding: 'utf8' },
      ),
    )[0];
    await writeFile(join(temporary, 'package.json'), '{"private":true,"type":"module"}\n');
    execFileSync(
      'npm',
      [
        'install',
        '--ignore-scripts',
        '--offline',
        '--no-audit',
        '--no-fund',
        '--cache',
        join(temporary, 'cache'),
        join(temporary, packed.filename),
      ],
      { cwd: temporary, stdio: 'pipe' },
    );
    const manifest = JSON.parse(await readFile(join(root, 'packages/formula/wasm/manifest.json'), 'utf8'));
    await writeFile(
      join(temporary, 'consumer.mjs'),
      `
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { initializeFormula, runFormulaDiagnostics } from '@kn/formula';
const require = createRequire(import.meta.url);
assert.throws(() => require.resolve('react'));
const directory = dirname(dirname(require.resolve('@kn/formula')));
const expected = ${JSON.stringify(manifest)};
for (const [name, hash] of Object.entries(expected.files)) assert.equal(createHash('sha256').update(await readFile(join(directory, 'wasm', name))).digest('hex'), hash);
const report = await runFormulaDiagnostics();
assert.equal(report.passed, true, JSON.stringify(report));
assert.equal(report.files.reduce((sum, file) => sum + file.passed, 0), 365);
const engine = await initializeFormula();
const environment = {now:'2026-11-03T00:30:00.123Z',tz:'America/New_York'};
const compiled = engine.compile('Amount + 1', {Amount:{type:'NUMBER',nullable:false}});
assert.equal(engine.evaluate(compiled,{Amount:'9007199254740993'},environment),'9007199254740994');
const guard = engine.compile('IF(true,1,Hidden)');
let calls=0;const data=Object.defineProperty({},'Hidden',{get(){calls++;throw Error('source-value')}});
assert.equal(engine.evaluate(guard,data,environment),1);assert.equal(calls,0);
assert.equal(engine.evaluate(engine.compile('TODAY()'),{},environment),'2026-11-02');
compiled.dispose();guard.dispose();engine.dispose();
for (const [name, hash] of Object.entries(expected.files)) assert.equal(createHash('sha256').update(await readFile(join(directory, 'wasm', name))).digest('hex'), hash);
`,
    );
    // A pnpm bin shim's NODE_PATH reaches the workspace's hoisted store, where `react` is: the
    // consumer resolves only what it installed.
    const { NODE_PATH: _, ...env } = process.env;
    const result = spawnSync(process.execPath, ['consumer.mjs'], { cwd: temporary, encoding: 'utf8', env });
    expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
    await writeFile(
      join(temporary, 'consumer.ts'),
      `
import {initializeFormula, type FormulaEnvironment} from '@kn/formula';
const engine = await initializeFormula();
const environment: FormulaEnvironment = {now:'2026-11-03T00:00:00.000Z',tz:'UTC'};
const result = engine.evaluate(engine.compile('1'),{},environment);
void result;
// @ts-expect-error async initialization still requires a valid context field type
engine.compile('Amount',{Amount:{type:'F64'}});
// @ts-expect-error no AST/custom-function registration is public
engine.registerFunction('OVERRIDE',()=>1);
// @ts-expect-error no browser DOM globals are supplied to Node consumers
void document;
`,
    );
    await writeFile(
      join(temporary, 'tsconfig.json'),
      JSON.stringify({
        compilerOptions: {
          target: 'ES2023',
          lib: ['ES2023'],
          module: 'NodeNext',
          moduleResolution: 'NodeNext',
          strict: true,
          exactOptionalPropertyTypes: true,
          types: [],
          skipLibCheck: false,
          noEmit: true,
        },
        files: ['consumer.ts'],
      }),
    );
    const checked = spawnSync(
      process.execPath,
      [join(root, 'node_modules/typescript/bin/tsc'), '-p', 'tsconfig.json'],
      { cwd: temporary, encoding: 'utf8' },
    );
    expect(checked.status, `${checked.stdout}\n${checked.stderr}`).toBe(0);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}, 60_000);
