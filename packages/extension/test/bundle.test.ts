// @vitest-environment node
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { BundleFailure, bundle, checkBundle, sha256 } from '../src/bundle.ts';
import { runBundle } from '../src/run.ts';

const fixture = (name: string): string => fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));
const CLI = fileURLToPath(new URL('../node/cli.js', import.meta.url));
const scratch = mkdtempSync(join(tmpdir(), 'kn-extension-'));

afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

/** Whether a module's text has an `import` declaration or a dynamic `import()`. */
const hasImport = (code: string): boolean => /^\s*import[\s{*'"]|\bimport\s*\(/m.test(code);

describe('kn-extension bundle', { timeout: 120_000 }, () => {
  it('bundle makes one module without import', async () => {
    const built = await bundle(fixture('discount.ts'));

    // One module: the entry, the module it imports and `defineExtension`, with no import left.
    expect(hasImport(built.code)).toBe(false);
    expect(built.code).toContain('function defineExtension(');
    expect(built.code).toContain('const overLimit =');
    // No TypeScript is left, and nothing of where it was built.
    expect(built.code).not.toContain('Settings');
    expect(built.code).not.toContain('fixtures');
    // `defineExtension` gives each export, written or not.
    expect(built.exports).toEqual(['beforeSave', 'beforeDelete', 'validate']);
    expect(built.sha256).toBe(sha256(built.code));
    expect(built.sha256).toMatch(/^[0-9a-f]{64}$/);

    // The same sources give the same bytes.
    expect((await bundle(fixture('discount.ts'))).code).toBe(built.code);

    // It is a bundle the platform's engine runs.
    const settings = { maxDiscount: 20 };
    expect(await runBundle(built.code, { write: { after: { discount: 30 }, settings } })).toMatchObject({
      ok: true,
      value: { reject: [{ field: 'discount', code: 'DISCOUNT_TOO_HIGH', message: 'The discount is over the limit' }] },
    });
    expect(await runBundle(built.code, { write: { after: { discount: 10 }, settings } })).toMatchObject({
      ok: true,
      value: { change: { checked: true } },
    });
    expect(await runBundle(built.code, { entry: 'validate' })).toMatchObject({ ok: true, value: [] });
  });

  it('refuses an entry whose bundle would keep an import', async () => {
    for (const name of ['node-import.js', 'missing-import.js', 'dynamic-import.js']) {
      await expect(bundle(fixture(name)), name).rejects.toBeInstanceOf(BundleFailure);
    }
    await expect(bundle(fixture('node-import.js'))).rejects.toThrow(/node:fs/);
    await expect(bundle(fixture('missing-import.js'))).rejects.toThrow(/a-package-that-is-not-installed/);
    await expect(bundle(fixture('no-such-entry.ts'))).rejects.toBeInstanceOf(BundleFailure);
  });

  it('refuses a bundle with none of the three exports', async () => {
    await expect(bundle(fixture('no-exports.js'))).rejects.toThrow(
      /exports none of beforeSave, beforeDelete and validate/,
    );
  });

  it('checks a text as the platform does: an import is a syntax error of the engine', async () => {
    // kn-protocol `wit/vectors/bundle-with-import.js`, expected `WASM_COMPONENT_INVALID`.
    const withImport =
      "import { helper } from './helper.js'\n\nexport function beforeSave(write) {\n  return helper(write)\n}\n";
    await expect(checkBundle(withImport)).rejects.toThrow(/is not a bundle the engine compiles/);
    await expect(checkBundle('export function beforeSave( {')).rejects.toBeInstanceOf(BundleFailure);
    await expect(checkBundle('export const validate = () => [];')).resolves.toEqual({
      sha256: sha256('export const validate = () => [];'),
      exports: ['validate'],
    });
  });

  it('writes the bundle and prints its sha256 from the command line', () => {
    const out = join(scratch, 'discount.js');
    const printed = execFileSync(process.execPath, [CLI, 'bundle', fixture('discount.ts'), '--out', out], {
      encoding: 'utf8',
    });
    const code = readFileSync(out, 'utf8');
    expect(hasImport(code)).toBe(false);
    expect(printed).toContain(`sha256: ${sha256(code)}\n`);
    expect(printed).toContain('exports beforeSave, beforeDelete, validate');

    const refused = spawnSync(
      process.execPath,
      [CLI, 'bundle', fixture('node-import.js'), '--out', join(scratch, 'no.js')],
      {
        encoding: 'utf8',
      },
    );
    expect(refused.status).toBe(1);
    expect(refused.stderr).toContain('node:fs');

    for (const argv of [
      [],
      ['bundle'],
      ['bundle', fixture('discount.ts')],
      ['bundle', 'a', 'b', '--out', 'c'],
      ['pack'],
    ]) {
      const usage = spawnSync(process.execPath, [CLI, ...argv], { encoding: 'utf8' });
      expect(usage.status, argv.join(' ')).toBe(2);
      expect(usage.stderr).toContain('usage:');
    }
  });
});
