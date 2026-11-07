/**
 * Bundles (kn-dev spec p2/36; kn-protocol `schemas/config/bundle.v1.schema.json`, README →
 * Bundles): the browser reads a `*.kn-bundle.tgz` into the `files` and `bundle` members of a
 * `config-plans` request, and packs an export into one. The server never receives an archive.
 *
 * A bundle is a gzip-compressed POSIX ustar of regular files only: `bundle.json`, a sealed tree
 * under `tree/` and seed records under `seed/<collection>/k~<key>.json`. A pack sorts entries by
 * path bytes with mode 0644 and uid, gid and mtime zero; kn-protocol's vectors fix that tar.
 *
 * Reading stops at the first entry that is not a regular file, a path outside those three places,
 * a duplicate, or past `maxFiles` entries or `maxUnpackedBytes` unpacked bytes, before more is
 * decompressed (R1, R2, R4).
 */

/** `bundle.max-unpacked-bytes`'s default. */
export const BUNDLE_MAX_UNPACKED_BYTES = 33_554_432;
/** `bundle.max-files`'s default. */
export const BUNDLE_MAX_FILES = 40_000;

const MANIFEST = 'bundle.json';
const TREE = 'tree/';
const SEED = 'seed/';
const TREE_MANIFEST = 'config-tree.json';
const ENVIRONMENTS = 'environments/';
const BLOCK = 512;
const MAX_PATH_BYTES = 8192;
const MANIFEST_MEMBERS = ['formatVersion', 'name', 'version', 'title', 'description', 'requires'];
const SEED_MEMBERS = ['key', 'attributes', 'relationships'];

/** A file of a configuration tree. */
export interface TreeFile {
  readonly path: string;
  readonly content: string;
}

/** `bundle.json`. */
export interface BundleManifest {
  readonly formatVersion: 1;
  readonly name: string;
  readonly version: string;
  readonly title: string;
  readonly description?: string;
  readonly requires: {
    readonly platform?: string;
    readonly bundles?: readonly { readonly name: string; readonly version: string }[];
  };
}

/** One seed record of a request: its file's content plus the collection its folder names. */
export interface SeedRecord {
  readonly collection: string;
  readonly key: string;
  readonly attributes: Record<string, unknown>;
  readonly relationships?: Record<string, unknown>;
}

/** What a request sends of a bundle. */
export interface ReadBundle {
  /** The tree's files, `tree/` stripped, with only the selected overlay. */
  readonly files: readonly TreeFile[];
  /** The request's `bundle` member. */
  readonly bundle: { readonly manifest: BundleManifest; readonly seed: readonly SeedRecord[] };
}

export interface ReadBundleOptions {
  /** The overlay to keep: `environments/e~<environment>.json`. */
  readonly environment: string;
  /** Leave the seed records out (R18). */
  readonly noSeed?: boolean;
  readonly maxUnpackedBytes?: number;
  readonly maxFiles?: number;
}

/** A bundle that cannot be read or packed; `detail` names the reason. */
export class BundleError extends Error {
  override readonly name = 'BundleError';
}

const encoder = new TextEncoder();
const strict = new TextDecoder('utf-8', { fatal: true });

function utf8(bytes: Uint8Array, what: string): string {
  try {
    return strict.decode(bytes);
  } catch {
    throw new BundleError(`${what} is not UTF-8`);
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A relative tree path: portable ASCII, no empty, `.` or `..` component (kn-core `check_relative`). */
function checkRelative(path: string, what: string): void {
  if (path.length === 0 || path.length > MAX_PATH_BYTES || !/^[A-Za-z0-9_%~./-]+$/.test(path)) {
    throw new BundleError(`${what} is not a portable path`);
  }
  if (path.split('/').some((part) => part === '' || part === '.' || part === '..')) {
    throw new BundleError(`${what} leaves the bundle`);
  }
}

/** The overlay path of environment label `environment`. */
function overlayOf(environment: string): string {
  if (!/^[a-z][a-z0-9-]{0,62}$/.test(environment)) {
    throw new BundleError('the environment is not a label');
  }
  return `${ENVIRONMENTS}e~${environment}.json`;
}

/** The manifest's closed shape (R2): the server checks it again. */
export function checkManifest(manifest: unknown): asserts manifest is BundleManifest {
  if (!isObject(manifest)) {
    throw new BundleError('bundle.json is not an object');
  }
  const unknown = Object.keys(manifest).find((key) => !MANIFEST_MEMBERS.includes(key));
  if (unknown !== undefined) {
    throw new BundleError(`bundle.json has the unknown member ${unknown}`);
  }
  const name = manifest.name;
  if (
    manifest.formatVersion !== 1 ||
    typeof name !== 'string' ||
    !/^[a-z][a-z0-9-]{0,62}$/.test(name) ||
    typeof manifest.version !== 'string' ||
    typeof manifest.title !== 'string' ||
    !isObject(manifest.requires)
  ) {
    throw new BundleError('bundle.json is not a version 1 manifest');
  }
}

/** One seed file, `<collection>/k~<key>.json` below `seed/`, as a request's seed record. */
function seedRecord(relative: string, content: string): SeedRecord {
  const bad = () => new BundleError(`seed/${relative} is not a seed record`);
  const match = /^([a-z][a-z0-9_]{0,62})\/k~([a-z0-9][a-z0-9_-]{0,179})\.json$/.exec(relative);
  if (match === null) {
    throw bad();
  }
  const [, collection, key] = match as unknown as [string, string, string];
  let record: unknown;
  try {
    record = JSON.parse(content);
  } catch {
    throw bad();
  }
  if (
    !isObject(record) ||
    Object.keys(record).some((member) => !SEED_MEMBERS.includes(member)) ||
    record.key !== key ||
    !isObject(record.attributes) ||
    (record.relationships !== undefined && !isObject(record.relationships))
  ) {
    throw bad();
  }
  return { collection, ...(record as Omit<SeedRecord, 'collection'>) };
}

// ---- The container ---------------------------------------------------------------------------

function put(block: Uint8Array, at: number, text: string): void {
  block.set(encoder.encode(text), at);
}

function octal(block: Uint8Array, at: number, width: number, value: number): void {
  put(block, at, `${value.toString(8).padStart(width - 1, '0')}\0`);
}

function header(name: string, size: number): Uint8Array {
  const bytes = encoder.encode(name);
  let prefix = new Uint8Array(0);
  let leaf = bytes;
  if (bytes.length > 100) {
    const window = bytes.subarray(0, Math.min(bytes.length, 156));
    const cut = window.lastIndexOf(0x2f);
    if (cut <= 0 || bytes.length - cut - 1 > 100) {
      throw new BundleError(`${name} is too long for ustar`);
    }
    prefix = bytes.subarray(0, cut);
    leaf = bytes.subarray(cut + 1);
  }
  const block = new Uint8Array(BLOCK);
  block.set(leaf, 0);
  octal(block, 100, 8, 0o644);
  octal(block, 108, 8, 0);
  octal(block, 116, 8, 0);
  octal(block, 124, 12, size);
  octal(block, 136, 12, 0);
  put(block, 148, '        ');
  put(block, 156, '0');
  put(block, 257, 'ustar\0');
  put(block, 263, '00');
  octal(block, 329, 8, 0);
  octal(block, 337, 8, 0);
  block.set(prefix, 345);
  const sum = block.reduce((total, byte) => total + byte, 0);
  put(block, 148, `${sum.toString(8).padStart(6, '0')}\0 `);
  return block;
}

function compareBytes(a: Uint8Array, b: Uint8Array): number {
  const length = Math.min(a.length, b.length);
  for (let i = 0; i < length; i += 1) {
    const difference = (a[i] as number) - (b[i] as number);
    if (difference !== 0) {
      return difference;
    }
  }
  return a.length - b.length;
}

/** The ustar a pack writes before gzip: regular files sorted by path bytes, two zero blocks. */
export function tar(files: readonly TreeFile[]): Uint8Array {
  const entries = files
    .map((file) => ({ name: file.path, path: encoder.encode(file.path), content: encoder.encode(file.content) }))
    .sort((a, b) => compareBytes(a.path, b.path));
  const size = entries.reduce((total, entry) => total + BLOCK + Math.ceil(entry.content.length / BLOCK) * BLOCK, 0);
  const out = new Uint8Array(size + 2 * BLOCK);
  let at = 0;
  for (const entry of entries) {
    out.set(header(entry.name, entry.content.length), at);
    out.set(entry.content, at + BLOCK);
    at += BLOCK + Math.ceil(entry.content.length / BLOCK) * BLOCK;
  }
  return out;
}

function field(block: Uint8Array, at: number, width: number): Uint8Array {
  const raw = block.subarray(at, at + width);
  const end = raw.indexOf(0);
  return end === -1 ? raw : raw.subarray(0, end);
}

function parseOctal(raw: Uint8Array): number | null {
  const text = new TextDecoder().decode(raw).replace(/^[ \0]+|[ \0]+$/g, '');
  return /^[0-7]+$/.test(text) ? Number.parseInt(text, 8) : null;
}

/** The regular files of an uncompressed ustar, refusing every other kind of entry. */
function untar(bytes: Uint8Array, maxFiles: number): [string, Uint8Array][] {
  const malformed = () => new BundleError('the bundle is not a ustar archive');
  const entries: [string, Uint8Array][] = [];
  let at = 0;
  for (;;) {
    if (at + BLOCK > bytes.length) {
      throw malformed();
    }
    const block = bytes.subarray(at, at + BLOCK);
    if (block.every((byte) => byte === 0)) {
      return entries;
    }
    const stored = parseOctal(field(block, 148, 8));
    const sum = block.reduce((total, byte, i) => total + (i >= 148 && i < 156 ? 32 : byte), 0);
    if (stored !== sum || utf8(field(block, 257, 6), 'a header') !== 'ustar') {
      throw malformed();
    }
    const leaf = utf8(field(block, 0, 100), 'a file name');
    const prefix = utf8(field(block, 345, 155), 'a file name');
    const name = prefix === '' ? leaf : `${prefix}/${leaf}`;
    const kind = block[156];
    if (kind !== 0x30 && kind !== 0) {
      throw new BundleError(`${name} is not a regular file`);
    }
    const size = parseOctal(field(block, 124, 12));
    const start = at + BLOCK;
    if (size === null || start + size > bytes.length) {
      throw malformed();
    }
    entries.push([name, bytes.subarray(start, start + size)]);
    if (entries.length > maxFiles) {
      throw new BundleError('the bundle holds too many files');
    }
    at = start + Math.ceil(size / BLOCK) * BLOCK;
  }
}

/** Decompresses at most `limit` bytes: a larger stream is cancelled there (R4). */
async function gunzip(archive: Blob | Uint8Array, limit: number): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    const source = archive instanceof Uint8Array ? new Response(archive as BodyInit).body : archive.stream();
    if (source === null) {
      throw new BundleError('the bundle is empty');
    }
    const reader = source.pipeThrough(new DecompressionStream('gzip')).getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      total += value.length;
      if (total > limit) {
        await reader.cancel();
        throw new BundleError('the bundle unpacks past its size limit');
      }
      chunks.push(value);
    }
  } catch (error) {
    throw error instanceof BundleError ? error : new BundleError('the bundle is not gzip');
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}

async function gzip(bytes: Uint8Array): Promise<Uint8Array> {
  const source = new Response(bytes as BodyInit).body;
  if (source === null) {
    throw new BundleError('the bundle cannot be compressed');
  }
  return new Uint8Array(await new Response(source.pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
}

// ---- Reading and packing -----------------------------------------------------------------------

/** Reads a bundle (a picked file, or its bytes) into a request's `files` and `bundle` members. */
export async function readBundle(archive: Blob | Uint8Array, options: ReadBundleOptions): Promise<ReadBundle> {
  const overlay = overlayOf(options.environment);
  const maxUnpacked = options.maxUnpackedBytes ?? BUNDLE_MAX_UNPACKED_BYTES;
  const maxFiles = options.maxFiles ?? BUNDLE_MAX_FILES;
  if ((archive instanceof Uint8Array ? archive.length : archive.size) > maxUnpacked + 65_536) {
    throw new BundleError('the bundle file is larger than a bundle');
  }
  const seen = new Set<string>();
  let manifest: unknown;
  const files: TreeFile[] = [];
  const seed: SeedRecord[] = [];
  for (const [name, bytes] of untar(await gunzip(archive, maxUnpacked), maxFiles)) {
    if (seen.has(name)) {
      throw new BundleError(`${name} is in the bundle twice`);
    }
    seen.add(name);
    const content = utf8(bytes, name);
    if (name === MANIFEST) {
      try {
        manifest = JSON.parse(content);
      } catch {
        throw new BundleError('bundle.json is not JSON');
      }
    } else if (name.startsWith(TREE)) {
      const relative = name.slice(TREE.length);
      checkRelative(relative, name);
      if (!relative.startsWith(ENVIRONMENTS) || relative === overlay) {
        files.push({ path: relative, content });
      }
    } else if (name.startsWith(SEED)) {
      const relative = name.slice(SEED.length);
      checkRelative(relative, name);
      const record = seedRecord(relative, content);
      if (options.noSeed !== true) {
        seed.push(record);
      }
    } else {
      throw new BundleError(`${name} has no place in a bundle`);
    }
  }
  if (manifest === undefined) {
    throw new BundleError('the bundle has no bundle.json');
  }
  checkManifest(manifest);
  if (!files.some((file) => file.path === TREE_MANIFEST)) {
    throw new BundleError("the bundle's tree is not sealed");
  }
  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return { files, bundle: { manifest, seed } };
}

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonical);
  }
  if (isObject(value)) {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, canonical(value[key])]),
    );
  }
  return value;
}

/** `bundle.json` as a pack writes it: canonical pretty JSON and a final newline. */
export function manifestFile(manifest: BundleManifest): string {
  return `${JSON.stringify(canonical(manifest), null, 2)}\n`;
}

/**
 * Packs a sealed export (`config-exports`' files, `config-tree.json` among them) and seed records
 * into a bundle (R21).
 */
export async function packBundle(
  manifest: BundleManifest,
  tree: readonly TreeFile[],
  seed: readonly SeedRecord[] = [],
): Promise<Uint8Array> {
  checkManifest(manifest);
  if (!tree.some((file) => file.path === TREE_MANIFEST)) {
    throw new BundleError(`the tree holds no ${TREE_MANIFEST}: pack an exported, sealed tree`);
  }
  const files: TreeFile[] = [{ path: MANIFEST, content: manifestFile(manifest) }];
  for (const file of tree) {
    checkRelative(file.path, file.path);
    files.push({ path: `${TREE}${file.path}`, content: file.content });
  }
  for (const { collection, ...record } of seed) {
    const path = `${collection}/k~${record.key}.json`;
    const content = `${JSON.stringify(canonical(record), null, 2)}\n`;
    seedRecord(path, content);
    files.push({ path: `${SEED}${path}`, content });
  }
  if (files.length > BUNDLE_MAX_FILES) {
    throw new BundleError('the bundle holds too many files');
  }
  return gzip(tar(files));
}
