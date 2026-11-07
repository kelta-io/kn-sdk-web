import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  BUNDLE_MAX_UNPACKED_BYTES,
  BundleError,
  type BundleManifest,
  checkManifest,
  manifestFile,
  packBundle,
  readBundle,
  type TreeFile,
  tar,
} from './bundle.ts';
// kn-protocol `tests/vectors/36-bundle-vectors.json`, copied.
import vectors from './bundle.vectors.json' with { type: 'json' };

const MANIFEST: BundleManifest = { formatVersion: 1, name: 'crm', version: '1.0.0', title: 'CRM', requires: {} };
const OPTIONS = { environment: 'default' };

function blob(bytes: Uint8Array): Uint8Array {
  return new Uint8Array(bytes);
}

function archive(files: TreeFile[]): Uint8Array {
  return blob(gzipSync(tar(files)));
}

function sealed(): TreeFile[] {
  return [
    { path: 'bundle.json', content: manifestFile(MANIFEST) },
    { path: 'tree/config-tree.json', content: '{}' },
    { path: 'tree/collections/k~accounts.json', content: '{}' },
  ];
}

function withKind(block: Uint8Array, kind: number): Uint8Array {
  const out = block.slice();
  out[156] = kind;
  out.fill(0x20, 148, 156);
  const sum = out.reduce((total, byte) => total + byte, 0);
  out.set(new TextEncoder().encode(`${sum.toString(8).padStart(6, '0')}\0 `), 148);
  return out;
}

async function refusal(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(BundleError);
    return (error as BundleError).message;
  }
  throw new Error('expected a refusal');
}

describe('bundle', () => {
  it('writes the tars of the vectors', () => {
    for (const vector of vectors.tars) {
      const bytes = tar(vector.files);
      expect(bytes.length, vector.name).toBe(vector.bytes);
      expect(createHash('sha256').update(bytes).digest('hex'), vector.name).toBe(vector.sha256);
    }
    expect(manifestFile(MANIFEST)).toBe(vectors.tars[0]?.files[1]?.content);
  });

  it('packs deterministically and reads its pack back', async () => {
    const tree = [
      { path: 'config-tree.json', content: '{}' },
      { path: 'collections/k~accounts.json', content: '{}' },
      { path: 'environments/e~default.json', content: '{}' },
      { path: 'environments/e~other.json', content: '{}' },
    ];
    const seed = [{ collection: 'accounts', key: 'acme', attributes: { name: 'Acme' } }];
    const first = await packBundle(MANIFEST, tree, seed);
    expect(await packBundle(MANIFEST, tree, seed)).toEqual(first);
    const read = await readBundle(blob(first), OPTIONS);
    expect(read.files.map((file) => file.path)).toEqual([
      'collections/k~accounts.json',
      'config-tree.json',
      'environments/e~default.json',
    ]);
    expect(read.bundle).toEqual({ manifest: MANIFEST, seed });
    expect((await readBundle(blob(first), { ...OPTIONS, noSeed: true })).bundle.seed).toEqual([]);
    expect(await refusal(packBundle(MANIFEST, tree.slice(1)))).toContain('config-tree.json');
  });

  it('rejects_links_and_traversal', async () => {
    const link = new Uint8Array(512 * 3);
    link.set(withKind(tar([{ path: 'tree/collections/k~a.json', content: '' }]).subarray(0, 512), 0x32));
    expect(await refusal(readBundle(blob(gzipSync(link)), OPTIONS))).toContain('not a regular file');
    for (const path of ['tree/../etc/passwd', '/etc/passwd', 'other/file.json', 'seed/accounts/../x.json']) {
      await refusal(readBundle(archive([...sealed(), { path, content: '{}' }]), OPTIONS));
    }
    expect(
      await refusal(readBundle(archive([...sealed(), { path: 'tree/config-tree.json', content: '{}' }]), OPTIONS)),
    ).toContain('twice');
  });

  it('stops_a_gzip_bomb_early', async () => {
    const bomb = gzipSync(new Uint8Array(BUNDLE_MAX_UNPACKED_BYTES + 4096));
    expect(bomb.length).toBeLessThan(1_000_000);
    expect(await refusal(readBundle(blob(bomb), OPTIONS))).toContain('size limit');
    expect(await refusal(readBundle(archive(sealed()), { ...OPTIONS, maxFiles: 2 }))).toContain('too many files');
  });

  it('manifest_is_closed', async () => {
    expect(() => checkManifest({ ...MANIFEST, extra: 1 })).toThrow(BundleError);
    expect(() => checkManifest({ ...MANIFEST, name: 'CRM' })).toThrow(BundleError);
    expect(() => checkManifest(MANIFEST)).not.toThrow();
    const files = sealed();
    files[0] = { path: 'bundle.json', content: JSON.stringify({ ...MANIFEST, extra: 1 }) };
    await refusal(readBundle(archive(files), OPTIONS));
  });

  it('needs a sealed tree and well-formed seed records', async () => {
    await refusal(readBundle(archive(sealed().filter((file) => file.path !== 'tree/config-tree.json')), OPTIONS));
    for (const [path, content] of [
      ['seed/accounts/k~acme.json', '{"key": "other", "attributes": {}}'],
      ['seed/accounts/k~acme.json', '{"key": "acme"}'],
      ['seed/accounts/acme.json', '{"key": "acme", "attributes": {}}'],
      ['seed/Accounts/k~acme.json', '{"key": "acme", "attributes": {}}'],
    ] as const) {
      await refusal(readBundle(archive([...sealed(), { path, content }]), OPTIONS));
    }
    await refusal(readBundle(archive(sealed()), { environment: 'Not A Label' }));
  });
});
