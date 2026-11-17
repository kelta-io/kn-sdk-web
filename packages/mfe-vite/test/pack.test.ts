// @vitest-environment node
// packModule (kn-dev spec p4/08 C22): byte for byte kn-protocol's builder on its modules
// (`test/vectors/`, a symlink to kn-protocol's `modules/`: one directory per module, beside its
// `index.json`), and the digests it fills match the files.
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { jcs, packModule, sha256 } from '../src/pack.ts';

const VECTORS = resolve(import.meta.dirname, 'vectors');
const BASE = resolve(import.meta.dirname, '../../../build');
mkdirSync(BASE, { recursive: true });
const scratch = mkdtempSync(join(BASE, 'kn-pack-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

let count = 0;
const fresh = (): string => {
  count += 1;
  return join(scratch, `p${count}`);
};

/** A source directory from a vector: its manifest without the digest, and its package/. */
function sourceOf(vector: string, keepPath: boolean): string {
  const dir = fresh();
  mkdirSync(dir, { recursive: true });
  const manifest = JSON.parse(readFileSync(join(VECTORS, vector, 'kn-module.json'), 'utf8')) as Record<string, unknown>;
  const source = keepPath ? { ...manifest, package: { path: 'kn-package.json' } } : { ...manifest };
  if (!keepPath) {
    delete source.package;
  }
  writeFileSync(join(dir, 'kn-module.src.json'), `${JSON.stringify(source, null, 2)}\n`);
  cpSync(join(VECTORS, vector, 'package'), join(dir, 'package'), { recursive: true });
  return dir;
}

const vectors = readdirSync(VECTORS, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

describe('packModule', () => {
  it('has vectors', () => {
    expect(vectors.length).toBeGreaterThan(0);
  });

  it.each(vectors)("equals kn-protocol's builder byte for byte: %s", (vector) => {
    for (const keepPath of [true, false]) {
      const out = fresh();
      packModule(sourceOf(vector, keepPath), out);
      expect(readFileSync(join(out, 'kn-package.json'))).toEqual(
        readFileSync(join(VECTORS, vector, 'kn-package.json')),
      );
      if (keepPath) {
        expect(readFileSync(join(out, 'kn-module.json'))).toEqual(
          readFileSync(join(VECTORS, vector, 'kn-module.json')),
        );
      }
      const manifest = JSON.parse(readFileSync(join(out, 'kn-module.json'), 'utf8')) as { package: { sha256: string } };
      expect(manifest.package.sha256).toBe(sha256(readFileSync(join(out, 'kn-package.json'))));
    }
  });

  it('fills ui.manifest.sha256 and copies ui/', () => {
    const dir = sourceOf(vectors[0] ?? '', true);
    const src = JSON.parse(readFileSync(join(dir, 'kn-module.src.json'), 'utf8')) as Record<string, unknown>;
    writeFileSync(
      join(dir, 'kn-module.src.json'),
      JSON.stringify({ ...src, ui: { manifest: { path: 'ui/ui-manifest.json' } } }),
    );
    mkdirSync(join(dir, 'ui/assets'), { recursive: true });
    writeFileSync(join(dir, 'ui/assets/components-abc.js'), 'export const a = 1;\n');
    writeFileSync(join(dir, 'ui/ui-manifest.json'), `${JSON.stringify({ name: src.id, version: src.version })}\n`);
    const out = fresh();
    packModule(dir, out);
    const manifest = JSON.parse(readFileSync(join(out, 'kn-module.json'), 'utf8')) as {
      ui: { manifest: { path: string; sha256: string } };
    };
    expect(manifest.ui.manifest).toEqual({
      path: 'ui/ui-manifest.json',
      sha256: sha256(readFileSync(join(dir, 'ui/ui-manifest.json'))),
    });
    expect(readFileSync(join(out, 'ui/assets/components-abc.js'), 'utf8')).toBe('export const a = 1;\n');
    expect(readFileSync(join(out, 'ui/ui-manifest.json'))).toEqual(readFileSync(join(dir, 'ui/ui-manifest.json')));
  });

  it('refuses a UI manifest of another module or version, a link, binary content and a used output', () => {
    const dir = sourceOf(vectors[0] ?? '', true);
    mkdirSync(join(dir, 'ui'), { recursive: true });
    writeFileSync(join(dir, 'ui/ui-manifest.json'), JSON.stringify({ name: 'other', version: '9.9.9' }));
    expect(() => packModule(dir, fresh())).toThrow(/not /);
    rmSync(join(dir, 'ui'), { recursive: true });
    symlinkSync('/etc/hostname', join(dir, 'package/link.json'));
    expect(() => packModule(dir, fresh())).toThrow(/not a regular file/);
    rmSync(join(dir, 'package/link.json'));
    writeFileSync(join(dir, 'package/blob.bin'), Buffer.from([0xff, 0xfe, 0x00]));
    expect(() => packModule(dir, fresh())).toThrow(/not UTF-8/);
    rmSync(join(dir, 'package/blob.bin'));
    const used = fresh();
    mkdirSync(used);
    writeFileSync(join(used, 'x'), '');
    expect(() => packModule(dir, used)).toThrow(/not empty/);
  });

  it('jcs sorts member names by UTF-16 code units and writes ES numbers', () => {
    expect(jcs({ b: 1, a: [true, null, 'x'], é: 1.5, A: -0 })).toBe('{"A":0,"a":[true,null,"x"],"b":1,"é":1.5}');
    expect(() => jcs({ n: Number.NaN })).toThrow();
  });

  it('kn-module-pack writes the directory, and exits 2 on usage', () => {
    const bin = resolve(import.meta.dirname, '../node/pack-cli.js');
    const out = fresh();
    execFileSync(process.execPath, [bin, sourceOf(vectors[0] ?? '', true), out]);
    expect(readFileSync(join(out, 'kn-module.json'))).toEqual(
      readFileSync(join(VECTORS, vectors[0] ?? '', 'kn-module.json')),
    );
    expect(spawnSync(process.execPath, [bin]).status).toBe(2);
    expect(spawnSync(process.execPath, [bin, join(scratch, 'missing'), fresh()]).status).toBe(1);
  });
});
