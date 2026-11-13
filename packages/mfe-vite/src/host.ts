// `knShellHost`: the shell build's side of UI bundles (spec p2/09a → Shared singletons and the
// import map, The CSP hash, Pinning). From each first-party bundle's built `ui-manifest.json` it
//
// - adds one facade entry per shared specifier a bundle imports, exporting exactly those names
//   (D4: `export * from` a CommonJS build re-exports nothing, and a whole surface costs every user);
// - writes the static import map into `index.html`, before the first module script, mapping each
//   such specifier to its content-hashed facade under the shell's base;
// - writes the nginx include that sends the import map's hash as `Kn-Script-Hashes` (D3);
// - provides `virtual:kn-bundle-map`: each bundle's manifest URL, its hash and its exposed keys,
//   and the shared modules' versions and facade exports (D5);
// - writes the shell's chunk graph for `check-bundles.mjs`.
//
// In dev the import map points at virtual facade modules Vite serves, so a built bundle runs on the
// dev server with the shell's own React. Under Vitest (`mode === 'test'`) the bundle map comes from
// each bundle's `exposes.json`, with no build needed.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Plugin, ResolvedConfig } from 'vite';
import type { BundleManifest, ExposeKind, ExposeSpec } from './mfe.ts';
import { facadeName, installedVersion, packageOf, SHARED_SPECIFIERS, sri } from './shared.ts';

export interface HostBundle {
  readonly name: string;
  /** The bundle's built directory: `ui-manifest.json` and `assets/`. */
  readonly dir: string;
  /** The bundle's `exposes.json`, read under Vitest instead of a build. */
  readonly exposesFile: string;
}

export interface HostOptions {
  readonly bundles: readonly HostBundle[];
  /** The shell's root (for installed versions). */
  readonly root: string;
  /** Where the nginx include with `Kn-Script-Hashes` is written. */
  readonly hashesInclude: string;
  /** Where the shell's chunk graph is written for the checks. */
  readonly buildInfo: string;
  readonly shared?: readonly string[];
}

export const BUNDLE_MAP_ID = 'virtual:kn-bundle-map';
const RESOLVED_MAP = `\0${BUNDLE_MAP_ID}`;
const FACADE = 'kn-facade:';

interface Loaded {
  readonly bundle: HostBundle;
  readonly manifest: BundleManifest | null;
  readonly integrity: string;
  readonly exposes: Record<string, ExposeKind>;
}

function load(bundle: HostBundle, test: boolean): Loaded {
  const file = join(bundle.dir, 'ui-manifest.json');
  if (test) {
    const exposes = JSON.parse(readFileSync(bundle.exposesFile, 'utf8')) as Record<string, ExposeSpec>;
    return {
      bundle,
      manifest: null,
      integrity: `sha256-${'A'.repeat(43)}=`,
      exposes: Object.fromEntries(Object.entries(exposes).map(([key, expose]) => [key, expose.kind])),
    };
  }
  if (!existsSync(file)) {
    throw new Error(`${file} is missing: build the ${bundle.name} bundle first (pnpm run build)`);
  }
  const bytes = readFileSync(file);
  const manifest = JSON.parse(bytes.toString('utf8')) as BundleManifest;
  return {
    bundle,
    manifest,
    integrity: sri(bytes),
    exposes: Object.fromEntries(Object.entries(manifest.exposes).map(([key, expose]) => [key, expose.kind])),
  };
}

/** The union of names the bundles import from each shared specifier. */
function facadeExports(loaded: readonly Loaded[]): Map<string, string[]> {
  const names = new Map<string, Set<string>>();
  for (const { manifest } of loaded) {
    for (const [spec, need] of Object.entries(manifest?.shared ?? {})) {
      const all = names.get(spec) ?? new Set<string>();
      for (const name of need.imports) {
        all.add(name);
      }
      names.set(spec, all);
    }
  }
  return new Map([...names].sort(([a], [b]) => (a < b ? -1 : 1)).map(([spec, all]) => [spec, [...all].sort()]));
}

function facadeCode(spec: string, names: readonly string[]): string {
  const named = names.filter((name) => name !== 'default');
  const parts = [...(names.includes('default') ? ['default'] : []), ...named];
  // A specifier imported for its effect alone still gets a module that loads it.
  return parts.length === 0 ? `import '${spec}';\n` : `export { ${parts.join(', ')} } from '${spec}';\n`;
}

/** The inline import map exactly as written into `index.html`; its hash is the CSP's. */
export function importMapScript(imports: Readonly<Record<string, string>>): string {
  return JSON.stringify({ imports });
}

export function knShellHost(options: HostOptions): Plugin {
  const sharedList = options.shared ?? SHARED_SPECIFIERS;
  let config: ResolvedConfig;
  let loaded: Loaded[] = [];
  let facades = new Map<string, string[]>();
  let importMap = '';

  /** The bundle map's data: each bundle's pin and keys, and every shared module's version and exports. */
  const bundleMap = () => ({
    bundles: loaded.map((entry) => ({
      name: entry.bundle.name,
      manifest: `/ui/${entry.bundle.name}/ui-manifest.json`,
      integrity: entry.integrity,
      exposes: entry.exposes,
    })),
    shared: Object.fromEntries(
      sharedList.map((spec) => [
        spec,
        { version: installedVersion(packageOf(spec), options.root), exports: facades.get(spec) ?? [] },
      ]),
    ),
  });

  return {
    name: 'kn-shell-host',
    configResolved(resolved) {
      config = resolved;
      loaded = options.bundles.map((bundle) => load(bundle, resolved.mode === 'test'));
      facades = facadeExports(loaded);
    },
    config: (_user, env) => {
      if (env.command !== 'build' || env.mode === 'test') {
        return {};
      }
      const bundles = options.bundles.map((bundle) => load(bundle, false));
      const input: Record<string, string> = { index: join(options.root, 'index.html') };
      for (const spec of facadeExports(bundles).keys()) {
        input[facadeName(spec)] = `${FACADE}${spec}`;
      }
      return { build: { rolldownOptions: { input, preserveEntrySignatures: 'exports-only' } } };
    },
    resolveId(id) {
      if (id === BUNDLE_MAP_ID) {
        return RESOLVED_MAP;
      }
      return id.startsWith(FACADE) ? `\0${id}` : undefined;
    },
    load(id) {
      if (id === RESOLVED_MAP) {
        const { bundles, shared } = bundleMap();
        return `export const BUNDLES = ${JSON.stringify(bundles)};\nexport const SHARED = ${JSON.stringify(shared)};\n`;
      }
      if (id.startsWith(`\0${FACADE}`)) {
        const spec = id.slice(FACADE.length + 1);
        if (!sharedList.includes(spec)) {
          throw new Error(`${spec} is not on the shared list`);
        }
        return facadeCode(spec, facades.get(spec) ?? []);
      }
      return undefined;
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, context) {
        const imports: Record<string, string> = {};
        for (const spec of facades.keys()) {
          if (context.bundle === undefined) {
            // Dev: a virtual module Vite serves, importing the same optimized dependency the app does.
            imports[spec] = `/@id/__x00__${FACADE}${spec}`;
            continue;
          }
          const chunk = Object.values(context.bundle).find(
            (file) => file.type === 'chunk' && file.isEntry && file.name === facadeName(spec),
          );
          if (chunk === undefined) {
            throw new Error(`no facade chunk for ${spec}`);
          }
          imports[spec] = `${config.base}${chunk.fileName}`;
        }
        importMap = importMapScript(imports);
        const at = html.indexOf('<script type="module"');
        if (at < 0) {
          throw new Error('index.html has no module script');
        }
        return `${html.slice(0, at)}<script type="importmap">${importMap}</script>\n    ${html.slice(at)}`;
      },
    },
    writeBundle(_output, bundle) {
      mkdirSync(dirname(options.hashesInclude), { recursive: true });
      // nginx: the hash of index.html's one inline script, for the edge's `{scriptHashes}`.
      writeFileSync(
        options.hashesInclude,
        `# Generated by @kn/mfe-vite (spec p2/09a D3): the hash of index.html's inline import map.\nadd_header Kn-Script-Hashes "'${sri(importMap)}'" always;\n`,
      );
      const chunks = Object.fromEntries(
        Object.values(bundle)
          .filter((file) => file.type === 'chunk')
          .map((chunk) => [
            chunk.fileName,
            {
              name: chunk.name,
              isEntry: chunk.isEntry,
              facadeModuleId: chunk.facadeModuleId,
              imports: chunk.imports,
              dynamicImports: chunk.dynamicImports,
              moduleIds: chunk.moduleIds,
            },
          ]),
      );
      const facadeFiles = Object.fromEntries(
        [...facades].map(([spec, names]) => [
          spec,
          {
            file: Object.values(bundle).find(
              (file) => file.type === 'chunk' && file.isEntry && file.name === facadeName(spec),
            )?.fileName,
            exports: names,
          },
        ]),
      );
      mkdirSync(dirname(options.buildInfo), { recursive: true });
      writeFileSync(
        options.buildInfo,
        `${JSON.stringify({ root: options.root, base: config.base, importMap, bundleMap: bundleMap(), facades: facadeFiles, chunks }, null, 2)}\n`,
      );
    },
  };
}
