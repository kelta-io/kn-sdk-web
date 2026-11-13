// `knMfe`: the Vite plugin a UI bundle builds with (spec p2/09a → `@kn/mfe-vite` and the bundle
// manifest). A library build in ES-module format: one entry per exposed key, every shared
// specifier external, content-hashed chunks under `assets/`, and `ui-manifest.json`
// (`ui-bundle-manifest.v1`) beside them. A dynamic `import()` fails the build (B8): the shell's
// loader is the only thing that loads bundle files, so none loads without its hash.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { type Plugin, parseAst } from 'vite';
import { caretRange, installedVersion, packageOf, SHARED_SPECIFIERS, sri } from './shared.ts';

export type ExposeKind = 'page' | 'chrome' | 'action' | 'block';

export interface ExposeSpec {
  readonly kind: ExposeKind;
  /** The entry module, relative to the bundle's root. */
  readonly entry: string;
  readonly export: string;
}

export interface MfeOptions {
  /** The bundle's name; it is served under `/ui/<name>/`. */
  readonly name: string;
  /** The bundle's version (a first-party bundle: kn-shell's). */
  readonly version: string;
  readonly exposes: Readonly<Record<string, ExposeSpec>>;
  /** The bundle's root (its `package.json`'s directory). */
  readonly root: string;
  /** Where the bundle is written: `<outDir>/ui-manifest.json` and `<outDir>/assets/`. */
  readonly outDir: string;
  /** Where the build writes its module list for the checks (`check-bundles.mjs` B2). */
  readonly buildInfo?: string;
  readonly shared?: readonly string[];
}

export interface BundleManifest {
  readonly name: string;
  readonly version: string;
  readonly shared: Record<string, { readonly range: string; readonly imports: string[] }>;
  readonly exposes: Record<string, { kind: ExposeKind; file: string; export: string; imports: string[] }>;
  readonly files: Record<string, string>;
}

interface Node {
  readonly type: string;
  readonly [key: string]: unknown;
}

const isNode = (value: unknown): value is Node =>
  typeof value === 'object' && value !== null && typeof (value as { type?: unknown }).type === 'string';

/** Every node of an ESTree under `node`. */
function* walk(node: unknown): Generator<Node> {
  if (Array.isArray(node)) {
    for (const item of node) {
      yield* walk(item);
    }
    return;
  }
  if (!isNode(node)) {
    return;
  }
  yield node;
  for (const [key, value] of Object.entries(node)) {
    if (key !== 'type' && typeof value === 'object' && value !== null) {
      yield* walk(value);
    }
  }
}

const nameOf = (value: unknown): string | null => {
  if (!isNode(value)) {
    return null;
  }
  if (value.type === 'Identifier' && typeof value.name === 'string') {
    return value.name;
  }
  return value.type === 'Literal' && typeof value.value === 'string' ? value.value : null;
};

/**
 * The names `code` imports from each shared specifier, and every problem: a dynamic `import()`,
 * a namespace import or `export *` of a shared specifier (the facade would need its whole surface).
 */
export function sharedImports(
  code: string,
  shared: ReadonlySet<string>,
): { readonly imports: Map<string, Set<string>>; readonly problems: string[] } {
  const imports = new Map<string, Set<string>>();
  const problems: string[] = [];
  const add = (source: string, name: string): void => {
    const names = imports.get(source) ?? new Set<string>();
    names.add(name);
    imports.set(source, names);
  };
  for (const node of walk(parseAst(code))) {
    if (node.type === 'ImportExpression') {
      problems.push('a dynamic import() (spec p2/09a B8: the loader alone loads bundle files)');
      continue;
    }
    const source = isNode(node.source) && typeof node.source.value === 'string' ? node.source.value : null;
    if (source === null || !shared.has(source)) {
      continue;
    }
    if (node.type === 'ExportAllDeclaration') {
      problems.push(`export * from '${source}': name what the bundle uses`);
      continue;
    }
    for (const specifier of Array.isArray(node.specifiers) ? node.specifiers : []) {
      if (!isNode(specifier)) {
        continue;
      }
      if (specifier.type === 'ImportNamespaceSpecifier') {
        problems.push(`import * from '${source}': import names`);
      } else if (specifier.type === 'ImportDefaultSpecifier') {
        add(source, 'default');
      } else {
        const name = nameOf(node.type === 'ImportDeclaration' ? specifier.imported : specifier.local);
        if (name !== null) {
          add(source, name);
        }
      }
    }
    if (node.type === 'ImportDeclaration' && (!Array.isArray(node.specifiers) || node.specifiers.length === 0)) {
      // A bare `import 'react'` runs the module; the facade exists, with no name needed.
      imports.set(source, imports.get(source) ?? new Set());
    }
  }
  return { imports, problems };
}

/** The bundle's file name for an expose key: `core.setup-hub` → `core-setup-hub`. */
export function entryName(key: string): string {
  return key.replace(/[^a-z0-9]+/gi, '-');
}

export function knMfe(options: MfeOptions): Plugin {
  const shared = new Set(options.shared ?? SHARED_SPECIFIERS);
  const external = (id: string): boolean => shared.has(id);
  return {
    name: 'kn-mfe',
    apply: 'build',
    enforce: 'post',
    config: (_config, env) => ({
      root: options.root,
      // A library build keeps `process.env.NODE_ENV` as written, and the browser has no `process`:
      // a dependency that reads it would throw when its chunk loads (kn-dev spec p3/13 D26).
      define: { 'process.env.NODE_ENV': JSON.stringify(env.mode) },
      // The bundle ships no copy of a public dir and no CSS: its classes are in the shell's sheet.
      publicDir: false,
      build: {
        outDir: options.outDir,
        emptyOutDir: true,
        sourcemap: false,
        assetsInlineLimit: 0,
        modulePreload: false,
        lib: {
          entry: Object.fromEntries(
            Object.entries(options.exposes).map(([key, expose]) => [
              entryName(key),
              resolve(options.root, expose.entry),
            ]),
          ),
          formats: ['es'],
        },
        rolldownOptions: {
          external,
          output: {
            entryFileNames: 'assets/[name]-[hash].js',
            chunkFileNames: 'assets/[name]-[hash].js',
          },
        },
      },
    }),
    generateBundle(_output, bundle) {
      const chunks = Object.values(bundle).filter((file) => file.type === 'chunk');
      for (const file of Object.values(bundle)) {
        if (file.type === 'asset') {
          this.error(`the bundle emits ${file.fileName}: a bundle ships JavaScript only`);
        }
      }
      const imported = new Map<string, Set<string>>();
      for (const chunk of chunks) {
        const { imports, problems } = sharedImports(chunk.code, shared);
        for (const problem of problems) {
          this.error(`${chunk.fileName}: ${problem}`);
        }
        if (chunk.dynamicImports.length > 0) {
          this.error(`${chunk.fileName}: a dynamic import() (spec p2/09a B8)`);
        }
        for (const [source, names] of imports) {
          const all = imported.get(source) ?? new Set<string>();
          for (const name of names) {
            all.add(name);
          }
          imported.set(source, all);
        }
      }
      const byFile = new Map(chunks.map((chunk) => [chunk.fileName, chunk]));
      const closure = (fileName: string, seen = new Set<string>()): Set<string> => {
        for (const dep of byFile.get(fileName)?.imports ?? []) {
          if (byFile.has(dep) && !seen.has(dep)) {
            seen.add(dep);
            closure(dep, seen);
          }
        }
        return seen;
      };
      const manifest: BundleManifest = {
        name: options.name,
        version: options.version,
        shared: Object.fromEntries(
          [...imported]
            .sort(([a], [b]) => (a < b ? -1 : 1))
            .map(([source, names]) => [
              source,
              { range: caretRange(installedVersion(packageOf(source), options.root)), imports: [...names].sort() },
            ]),
        ),
        exposes: {},
        files: Object.fromEntries(
          chunks.map((chunk) => [chunk.fileName, sri(chunk.code)] as const).sort(([a], [b]) => (a < b ? -1 : 1)),
        ),
      };
      for (const [key, expose] of Object.entries(options.exposes)) {
        const entry = resolve(options.root, expose.entry);
        const chunk = chunks.find((candidate) => candidate.isEntry && candidate.facadeModuleId === entry);
        if (chunk === undefined) {
          this.error(`${key}: no entry chunk for ${expose.entry}`);
        }
        if (!chunk.exports.includes(expose.export)) {
          this.error(`${key}: ${chunk.fileName} does not export ${expose.export}`);
        }
        manifest.exposes[key] = {
          kind: expose.kind,
          file: chunk.fileName,
          export: expose.export,
          imports: [...closure(chunk.fileName)].sort(),
        };
      }
      this.emitFile({ type: 'asset', fileName: 'ui-manifest.json', source: `${JSON.stringify(manifest, null, 2)}\n` });
      if (options.buildInfo !== undefined) {
        mkdirSync(dirname(options.buildInfo), { recursive: true });
        writeFileSync(
          options.buildInfo,
          `${JSON.stringify(
            {
              name: options.name,
              chunks: Object.fromEntries(chunks.map((chunk) => [chunk.fileName, { moduleIds: chunk.moduleIds }])),
            },
            null,
            2,
          )}\n`,
        );
      }
    },
  };
}
