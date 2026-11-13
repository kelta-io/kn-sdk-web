// `packModule` (kn-dev spec p4/08 C22; the bin `kn-module-pack`): a publishable module directory
// from a source directory holding `kn-module.src.json` (the manifest without digests), `package/`
// and, for a module with a UI, `ui/` (what `knModule` wrote). The output holds
//
// - `kn-package.json`: spec p4/01 C21's package document, every file below `package/` as
//   `{path, content}` sorted by path (byte order), serialized as RFC 8785 canonical JSON with no
//   final newline;
// - `kn-module.json`: the source manifest with `package` `{path: "kn-package.json", sha256}` and
//   `ui.manifest.sha256` filled, two-space JSON and a final newline;
// - `ui/`, copied byte for byte.
//
// Its output equals kn-protocol's builder (`scripts/module-packages.mjs`) byte for byte on
// kn-protocol's modules (`test/pack.test.ts`). Any static host serves the result (spec p4/01 C14).
import { createHash } from 'node:crypto';
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const SOURCE_MANIFEST = 'kn-module.src.json';
export const MANIFEST = 'kn-module.json';
export const DOCUMENT = 'kn-package.json';
export const UI_MANIFEST = 'ui/ui-manifest.json';

/** RFC 8785 (JCS) for JSON values: member names sorted by UTF-16 code units, ES number form. */
export function jcs(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(jcs).join(',')}]`;
  }
  if (value !== null && typeof value === 'object') {
    const record = value as Readonly<Record<string, unknown>>;
    return `{${Object.keys(record)
      .filter((key) => record[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${jcs(record[key])}`)
      .join(',')}}`;
  }
  if (typeof value === 'number' && !Number.isFinite(value)) {
    throw new Error(`jcs: ${value} is not a JSON number`);
  }
  if (value === undefined || typeof value === 'function' || typeof value === 'symbol' || typeof value === 'bigint') {
    throw new Error(`jcs: a ${typeof value} is not JSON`);
  }
  return JSON.stringify(value);
}

export const sha256 = (bytes: string | Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

const byteOrder = (a: string, b: string): number => Buffer.compare(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));

const UTF8 = new TextDecoder('utf-8', { fatal: true });

/** Every regular file below `dir`, relative with `/`; a symbolic link or other entry is refused. */
function filesBelow(dir: string, prefix = '', out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    const stat = lstatSync(path);
    if (stat.isDirectory()) {
      filesBelow(path, `${prefix}${name}/`, out);
    } else if (stat.isFile()) {
      out.push(`${prefix}${name}`);
    } else {
      throw new Error(`packModule: ${prefix}${name} is not a regular file`);
    }
  }
  return out;
}

/** The package document of `packageDir`, as canonical text. */
export function packageDocument(packageDir: string): string {
  const files = filesBelow(packageDir)
    .sort(byteOrder)
    .map((path) => {
      let content: string;
      try {
        content = UTF8.decode(readFileSync(join(packageDir, path)));
      } catch {
        throw new Error(`packModule: package/${path} is not UTF-8 text`);
      }
      return { path, content };
    });
  if (files.length === 0) {
    throw new Error('packModule: package/ holds no file');
  }
  return jcs({ formatVersion: 1, files });
}

type Manifest = Readonly<Record<string, unknown>>;

export interface PackedModule {
  /** `kn-module.json`'s text. */
  readonly manifest: string;
  /** `kn-package.json`'s text. */
  readonly document: string;
  /** `ui/ui-manifest.json`'s bytes, or null for a module with no UI. */
  readonly uiManifest: Uint8Array | null;
}

/** The two files `packModule` writes for the source directory `source`, without writing them. */
export function packedModule(source: string): PackedModule {
  const manifestFile = join(source, SOURCE_MANIFEST);
  if (!existsSync(manifestFile)) {
    throw new Error(`packModule: no ${SOURCE_MANIFEST} in ${source}`);
  }
  const parsed: unknown = JSON.parse(readFileSync(manifestFile, 'utf8'));
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`packModule: ${SOURCE_MANIFEST} is not an object`);
  }
  const current = parsed as Manifest;
  const document = packageDocument(join(source, 'package'));
  let manifest: Manifest = { ...current, package: { path: DOCUMENT, sha256: sha256(document) } };
  const uiDir = join(source, 'ui');
  let uiManifest: Uint8Array | null = null;
  if (current.ui !== undefined || existsSync(uiDir)) {
    const ui = (current.ui ?? {}) as Readonly<Record<string, unknown>>;
    const pinned = (ui.manifest ?? {}) as Readonly<Record<string, unknown>>;
    const path = typeof pinned.path === 'string' ? pinned.path : UI_MANIFEST;
    if (path !== UI_MANIFEST) {
      throw new Error(`packModule: ui.manifest.path is ${UI_MANIFEST}`);
    }
    const file = join(source, path);
    if (!existsSync(file)) {
      throw new Error(`packModule: no ${path}: build the UI with knModule first`);
    }
    uiManifest = readFileSync(file);
    const bundle = JSON.parse(UTF8.decode(uiManifest)) as Readonly<Record<string, unknown>>;
    if (bundle.name !== current.id || bundle.version !== current.version) {
      throw new Error(
        `packModule: ${path} is ${String(bundle.name)} ${String(bundle.version)}, not ${String(current.id)} ${String(current.version)}`,
      );
    }
    manifest = { ...manifest, ui: { ...ui, manifest: { path, sha256: sha256(uiManifest) } } };
  }
  return { manifest: `${JSON.stringify(manifest, null, 2)}\n`, document, uiManifest };
}

/**
 * Writes the publishable module directory `out` (`kn-module.json`, `kn-package.json`, `ui/`) from
 * the source directory `source`. `out` must not exist or be empty.
 */
export function packModule(source: string, out: string): PackedModule {
  const packed = packedModule(source);
  if (existsSync(out) && readdirSync(out).length > 0) {
    throw new Error(`packModule: ${out} is not empty`);
  }
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, DOCUMENT), packed.document);
  writeFileSync(join(out, MANIFEST), packed.manifest);
  if (packed.uiManifest !== null) {
    for (const path of filesBelow(join(source, 'ui'))) {
      mkdirSync(join(out, 'ui', path, '..'), { recursive: true });
      cpSync(join(source, 'ui', path), join(out, 'ui', path));
    }
  }
  return packed;
}
