// `knModule` (kn-dev spec p4/08 C21, Annex E): the Vite plugin a module's UI builds with. It reads
// the `registerComponent` calls of the components entry statically and the descriptors beside the
// code, runs M1–M9, and writes the module bundle (`<outDir>/ui-manifest.json`, `ui-bundle-manifest.v1`,
// and `<outDir>/assets/*`) and the package's `components` records (`componentsOut`, sorted by key,
// spec p2/08's canonical pretty form). One source gives both pinned files, so the bundle and the
// package agree by construction, and kn-core's plan checks (spec p4/08 C15, U1–U10) agree with
// this build's. With `check` (or `vite build -- --check`, or `KN_MODULE_CHECK=1`) it writes no
// `componentsOut` and fails when the committed file differs from a fresh generation (M9).
//
// With `isolated: true` (kn-dev spec p4/14 C19) it builds an isolated bundle instead, one that
// runs in a sandboxed frame behind `ui-bridge.v1` and shares nothing with the shell: every import
// bundled, `shared: {}`, and one entry per expose that imports the components entry and calls
// `serve` from `@kn/shell-api/isolated` (which also gives the entry's `registerComponent`). It
// exposes blocks only and runs M1–M4, M7–M9 and I1–I5; M5 and M6 are inverted (no import may stay
// outside the bundle, I4). I5 reads the package's `ui-views` and `ui-slot-assignments` records
// beside `componentsOut`.
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { type Plugin, parseAst } from 'vite';
import componentSchema from './component.v1.schema.json' with { type: 'json' };
import configTypeSchema from './config-type-schema.v1.schema.json' with { type: 'json' };
import { entryName, sharedImports } from './mfe.ts';
import surface from './module-surface.json' with { type: 'json' };
import { caretRange, packageOf, SHARED_SPECIFIERS, sri } from './shared.ts';

export interface ModuleOptions {
  /** The module's id (its manifest's `id`): every component key starts with `<id>.`. */
  readonly id: string;
  /** The module's version (its manifest's `version`). */
  readonly version: string;
  /** The components entry, relative to `root`: one `registerComponent` export per component. */
  readonly components: string;
  /** The descriptors' directory, relative to `root`: one `component.v1` JSON file per component. */
  readonly descriptors: string;
  /** Where the bundle is written, relative to `root`: `ui-manifest.json` and `assets/`. */
  readonly outDir: string;
  /** The package's components records file, relative to `root` (`package/records/components.json`). */
  readonly componentsOut: string;
  /** The module's root; default Vite's `root`, else the working directory. */
  readonly root?: string;
  /** Check `componentsOut` instead of writing it (M9). */
  readonly check?: boolean;
  /** Build an isolated bundle (spec p4/14 C19): it runs in a sandboxed frame and shares nothing. */
  readonly isolated?: boolean;
}

export type ModuleExposeKind = 'block' | 'action';

/** One `registerComponent` export of the components entry. */
export interface Registration {
  readonly key: string;
  /** The exported const's name. */
  readonly name: string;
}

export interface ModuleBundleManifest {
  readonly name: string;
  readonly version: string;
  readonly shared: Record<string, { readonly range: string; readonly imports: string[] }>;
  readonly exposes: Record<string, { kind: ModuleExposeKind; file: string; export: string; imports: string[] }>;
  readonly files: Record<string, string>;
}

type Json = Readonly<Record<string, unknown>>;

/** A failed check: its number (`M1`…`M9`, `I1`…`I5`) and what is wrong. */
export class ModuleCheckError extends Error {
  readonly check: string;
  constructor(check: string, message: string) {
    super(`knModule ${check}: ${message}`);
    this.name = 'ModuleCheckError';
    this.check = check;
  }
}

const fail = (check: string, message: string): never => {
  throw new ModuleCheckError(check, message);
};

/** The component key grammar (`component.v1` `key`). */
const KEY = /^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)+$/;
/** The module id grammar (`ui-bundle-manifest.v1` `name`). */
const MODULE_ID = /^[a-z][a-z0-9-]{0,62}$/;
/** Module ids reserved for every source (spec p4/08 C24). */
const RESERVED_IDS = new Set(['kn', 'core', 'shell', 'tenant', 'label']);
/** Where a module component may stand (spec p4/08 C14). */
const MODULE_PLACEMENTS = new Set(['view', 'slot', 'record-action']);
/** A chunk holding a descriptor (spec p2/09 C7, K7): the member, quoted or bare. */
const PROPS_SCHEMA = /(^|[^A-Za-z0-9_$])["'`]?propsSchema["'`]?\s*:/;
/** Where `registerComponent` comes from: the shell's surface, or the isolated frame side. */
const SHELL_API = '@kn/shell-api';
const ISOLATED_API = '@kn/shell-api/isolated';
/** The view bindings an isolated block's packaged placement may not hold (spec p4/14 I5). */
const DATA_BINDINGS = ['$source', '$state', '$route', '$formula'] as const;
/** The directory, under the module's root, of the isolated entries; no file is written there. */
const ISOLATED_ENTRIES = '.kn-isolated';

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

interface Node {
  readonly type: string;
  readonly [key: string]: unknown;
}

const isNode = (value: unknown): value is Node => isObject(value) && typeof value.type === 'string';

const byCodePoint = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

function sortedDeep(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortedDeep);
  }
  if (isObject(value)) {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, item]) => item !== undefined)
        .sort(([a], [b]) => byCodePoint(a, b))
        .map(([key, item]) => [key, sortedDeep(item)]),
    );
  }
  return value;
}

/** Spec p2/08's canonical pretty JSON: sorted keys, 2-space indent, LF, a final newline. */
export function canonicalPretty(value: unknown): string {
  return `${JSON.stringify(sortedDeep(value), null, 2)}\n`;
}

/**
 * M1, M2: the registrations of a components entry's source. Every export is
 * `export const <name> = registerComponent('<literal key>', …)`, with `registerComponent` imported
 * from `@kn/shell-api`; type-only exports are allowed. Each key is under `<id>.`, matches the
 * component key grammar and is registered once. An isolated bundle imports it from
 * `@kn/shell-api/isolated` instead (`source`).
 */
export function registrations(
  code: string,
  id: string,
  file = 'components entry',
  source: string = SHELL_API,
): Registration[] {
  const program = parseAst(code, { lang: 'ts' }) as unknown as { readonly body: readonly unknown[] };
  const locals = new Set<string>();
  for (const statement of program.body) {
    if (isNode(statement) && statement.type === 'ImportDeclaration' && statement.importKind !== 'type') {
      const from = isNode(statement.source) ? statement.source.value : null;
      for (const specifier of Array.isArray(statement.specifiers) ? statement.specifiers : []) {
        if (
          from === source &&
          isNode(specifier) &&
          specifier.type === 'ImportSpecifier' &&
          specifier.importKind !== 'type' &&
          isNode(specifier.imported) &&
          specifier.imported.name === 'registerComponent' &&
          isNode(specifier.local) &&
          typeof specifier.local.name === 'string'
        ) {
          locals.add(specifier.local.name);
        }
      }
    }
  }
  const found: Registration[] = [];
  for (const statement of program.body) {
    if (!isNode(statement)) {
      continue;
    }
    if (statement.type === 'ExportDefaultDeclaration' || statement.type === 'ExportAllDeclaration') {
      fail(
        'M1',
        `${file}: ${statement.type === 'ExportAllDeclaration' ? 'export *' : 'export default'}; export one registerComponent const per component`,
      );
    }
    if (statement.type !== 'ExportNamedDeclaration' || statement.exportKind === 'type') {
      continue;
    }
    const declaration = statement.declaration;
    if (
      isNode(declaration) &&
      (declaration.type === 'TSInterfaceDeclaration' || declaration.type === 'TSTypeAliasDeclaration')
    ) {
      continue;
    }
    if (!isNode(declaration) || declaration.type !== 'VariableDeclaration' || declaration.kind !== 'const') {
      fail('M1', `${file}: every export is \`export const <name> = registerComponent('<key>', …)\``);
    }
    const declarators = (declaration as Node).declarations;
    for (const declarator of Array.isArray(declarators) ? declarators : []) {
      const name = isNode(declarator) && isNode(declarator.id) ? declarator.id.name : null;
      const init = isNode(declarator) ? declarator.init : null;
      const args = isNode(init) && Array.isArray(init.arguments) ? init.arguments : [];
      const [keyNode] = args;
      if (
        typeof name !== 'string' ||
        !isNode(init) ||
        init.type !== 'CallExpression' ||
        !isNode(init.callee) ||
        init.callee.type !== 'Identifier' ||
        typeof init.callee.name !== 'string' ||
        !locals.has(init.callee.name) ||
        args.length !== 2 ||
        !isNode(keyNode) ||
        keyNode.type !== 'Literal' ||
        typeof keyNode.value !== 'string'
      ) {
        fail(
          'M1',
          `${file}: export ${typeof name === 'string' ? name : '?'} is not \`registerComponent('<literal key>', value)\` with registerComponent imported from ${source}`,
        );
      }
      found.push({ key: (keyNode as Node).value as string, name: name as string });
    }
  }
  if (found.length === 0) {
    fail('M1', `${file}: no registerComponent export`);
  }
  const seen = new Set<string>();
  for (const { key } of found) {
    if (!key.startsWith(`${id}.`) || !KEY.test(key) || key.length > 100) {
      fail('M2', `${key}: a key starts with ${id}. and matches the component key grammar`);
    }
    if (seen.has(key)) {
      fail('M2', `${key} is registered twice`);
    }
    seen.add(key);
  }
  return found;
}

/** The descriptors of `dir`: every `*.json` file, by file name. */
export function readDescriptors(dir: string): { readonly file: string; readonly descriptor: Json }[] {
  if (!existsSync(dir)) {
    fail('M3', `no descriptors directory ${dir}`);
  }
  return readdirSync(dir)
    .filter((name) => name.endsWith('.json'))
    .sort(byCodePoint)
    .map((file) => {
      let descriptor: unknown;
      try {
        descriptor = JSON.parse(readFileSync(join(dir, file), 'utf8'));
      } catch (error) {
        return fail('M4', `${file}: not JSON (${error instanceof Error ? error.message : String(error)})`);
      }
      if (!isObject(descriptor)) {
        fail('M4', `${file}: a descriptor is an object`);
      }
      return { file, descriptor: descriptor as Json };
    });
}

let validator: ((descriptor: unknown) => string[]) | null = null;

/** `component.v1` (kn-protocol's, read in place), errors as `path message`. */
function validateComponent(descriptor: unknown): string[] {
  if (validator === null) {
    const ajv = new Ajv2020({ allErrors: true, strict: false });
    ajv.addSchema(configTypeSchema);
    const validate = ajv.compile(componentSchema);
    validator = (value) =>
      validate(value) ? [] : (validate.errors ?? []).map((error) => `${error.instancePath} ${error.message ?? ''}`);
  }
  return validator(descriptor);
}

/** A module component's expose kind: `action` for `record-action`, else `block` (C14). */
export function exposeKind(descriptor: Json): ModuleExposeKind {
  return Array.isArray(descriptor.placements) && descriptor.placements.includes('record-action') ? 'action' : 'block';
}

/**
 * M3, M4: each registered key has exactly one descriptor and each descriptor one registration;
 * each descriptor validates against `component.v1` and follows spec p4/08 C14. Answers the
 * descriptors by key. For an isolated bundle (spec p4/14 Annex D) an action is I1, a block with a
 * `record-action` placement I2 and a block with slots I3.
 */
export function checkDescriptors(
  registered: readonly Registration[],
  descriptors: readonly { readonly file: string; readonly descriptor: Json }[],
  isolated = false,
): Map<string, Json> {
  const byKey = new Map<string, Json>();
  for (const { file, descriptor } of descriptors) {
    const key = descriptor.key;
    if (typeof key !== 'string') {
      fail('M4', `${file}: no key`);
    }
    if (byKey.has(key as string)) {
      fail('M3', `${key}: more than one descriptor`);
    }
    byKey.set(key as string, descriptor);
  }
  const keys = new Set(registered.map(({ key }) => key));
  for (const { key } of registered) {
    if (!byKey.has(key)) {
      fail('M3', `${key}: registered with no descriptor`);
    }
  }
  for (const key of byKey.keys()) {
    if (!keys.has(key)) {
      fail('M3', `${key}: a descriptor with no registration`);
    }
  }
  for (const [key, descriptor] of byKey) {
    const problems = validateComponent(descriptor);
    if (problems.length > 0) {
      fail('M4', `${key}: not a component.v1 descriptor (${problems.join('; ')})`);
    }
    if (descriptor.codeExport !== null && descriptor.codeExport !== undefined) {
      fail('M4', `${key}: codeExport is null (a module component is loaded by key)`);
    }
    if (descriptor.bundle !== null && descriptor.bundle !== undefined) {
      fail('M4', `${key}: bundle is null`);
    }
    const placements = Array.isArray(descriptor.placements) ? descriptor.placements.map(String) : [];
    if (isolated && placements.length === 1 && placements[0] === 'record-action') {
      fail('I1', `${key}: an action (ISOLATED_KIND); an isolated bundle exposes blocks only`);
    }
    if (isolated && placements.includes('record-action')) {
      fail('I2', `${key}: a record-action placement (ISOLATED_PLACEMENT); a frame cannot stand in a record page`);
    }
    if (isolated && Array.isArray(descriptor.slots) && descriptor.slots.length > 0) {
      fail('I3', `${key}: slots (ISOLATED_SLOTS); a frame cannot hold the shell's children`);
    }
    if (placements.length === 0 || placements.some((placement) => !MODULE_PLACEMENTS.has(placement))) {
      fail('M4', `${key}: placements are a non-empty subset of view, slot and record-action`);
    }
    if (placements.includes('record-action') && placements.length > 1) {
      fail('M4', `${key}: record-action comes alone (an action is not a block)`);
    }
  }
  return byKey;
}

/** The package's `components` records file: the descriptors sorted by key, canonical pretty. */
export function componentsRecords(descriptors: ReadonlyMap<string, Json>): string {
  return canonicalPretty({
    collection: 'components',
    records: [...descriptors.keys()].sort(byCodePoint).map((key) => descriptors.get(key)),
  });
}

const pointerToken = (segment: string | number): string => String(segment).replace(/~/g, '~0').replace(/\//g, '~1');

/** The JSON pointer of the first data binding (`$source`, `$state`, `$route`, `$formula`) in `value`. */
function dataBinding(value: unknown, pointer: string): string | null {
  if (Array.isArray(value)) {
    for (const [index, item] of value.entries()) {
      const found = dataBinding(item, `${pointer}/${index}`);
      if (found !== null) {
        return found;
      }
    }
    return null;
  }
  if (isObject(value)) {
    for (const binding of DATA_BINDINGS) {
      if (Object.hasOwn(value, binding)) {
        return `${pointer}/${pointerToken(binding)}`;
      }
    }
    for (const [key, item] of Object.entries(value)) {
      const found = dataBinding(item, `${pointer}/${pointerToken(key)}`);
      if (found !== null) {
        return found;
      }
    }
  }
  return null;
}

interface PlacementProblem {
  readonly key: string;
  readonly pointer: string;
  readonly what: string;
}

/** The first node of `nodes` (and its slots) that places one of `blocks` with a data binding or a wired event. */
function viewProblem(nodes: unknown, pointer: string, blocks: ReadonlySet<string>): PlacementProblem | null {
  if (!Array.isArray(nodes)) {
    return null;
  }
  for (const [index, node] of nodes.entries()) {
    if (!isObject(node)) {
      continue;
    }
    const at = `${pointer}/${index}`;
    if (node.kind === 'component' && typeof node.type === 'string' && blocks.has(node.type)) {
      const binding = dataBinding(node.props, `${at}/props`);
      if (binding !== null) {
        return { key: node.type, pointer: binding, what: 'binds data into its props' };
      }
      if (isObject(node.events)) {
        for (const [event, actions] of Object.entries(node.events)) {
          if (Array.isArray(actions) && actions.length > 0) {
            return { key: node.type, pointer: `${at}/events/${pointerToken(event)}`, what: 'wires its events' };
          }
        }
      }
    }
    if (isObject(node.slots)) {
      for (const [slot, children] of Object.entries(node.slots)) {
        const found = viewProblem(children, `${at}/slots/${pointerToken(slot)}`, blocks);
        if (found !== null) {
          return found;
        }
      }
    }
  }
  return null;
}

/**
 * I5 (spec p4/14 Annex D, `ISOLATED_BINDING`): a packaged `ui-views` or `ui-slot-assignments`
 * row that places one of the module's own blocks gives its props only literals and `$message`,
 * and wires none of its events, so the module author is never its own view author. Reads every
 * `*.json` records file of `recordsDir` (spec p4/01 `records/<collection>.json`) of those two
 * collections; a pointer is relative to the row.
 */
export function checkPackagedPlacements(recordsDir: string, blocks: ReadonlySet<string>): void {
  if (!existsSync(recordsDir)) {
    return;
  }
  for (const file of readdirSync(recordsDir)
    .filter((name) => name.endsWith('.json'))
    .sort(byCodePoint)) {
    let document: unknown;
    try {
      document = JSON.parse(readFileSync(join(recordsDir, file), 'utf8'));
    } catch {
      continue;
    }
    if (!isObject(document) || !Array.isArray(document.records)) {
      continue;
    }
    const collection = document.collection;
    if (collection !== 'ui-views' && collection !== 'ui-slot-assignments') {
      continue;
    }
    for (const row of document.records) {
      if (!isObject(row)) {
        continue;
      }
      let problem: PlacementProblem | null = null;
      if (collection === 'ui-views') {
        problem = isObject(row.definition) ? viewProblem(row.definition.nodes, '/definition/nodes', blocks) : null;
      } else if (
        isObject(row.target) &&
        row.target.kind === 'component' &&
        typeof row.target.ref === 'string' &&
        blocks.has(row.target.ref)
      ) {
        const binding = dataBinding(row.target.params, '/target/params');
        problem =
          binding === null ? null : { key: row.target.ref, pointer: binding, what: 'binds data into its props' };
      }
      if (problem !== null) {
        fail(
          'I5',
          `${problem.key}: the ${collection} row ${String(row.name)} ${problem.what} at ${problem.pointer} (ISOLATED_BINDING); a packaged placement of an isolated block holds only literals and $message`,
        );
      }
    }
  }
}

/** The directory each shared-list package resolves to from `root`, real paths (M6). */
function sharedPackageDirs(root: string): Map<string, string> {
  const dirs = new Map<string, string>();
  for (const pkg of new Set(SHARED_SPECIFIERS.map(packageOf))) {
    for (let dir = root; ; dir = dirname(dir)) {
      const candidate = join(dir, 'node_modules', pkg);
      if (existsSync(candidate)) {
        dirs.set(pkg, realpathSync(candidate));
        break;
      }
      if (dirname(dir) === dir) {
        break;
      }
    }
  }
  return dirs;
}

/** The shared-list package a bundled module id belongs to, or null (M6). */
function sharedPackageOf(id: string, dirs: ReadonlyMap<string, string>): string | null {
  const path = id.replace(/^\0/, '').replace(/\?.*$/, '');
  for (const [pkg, dir] of dirs) {
    if (path.startsWith(`${dir}${sep}`) || path.includes(`${sep}node_modules${sep}${pkg.split('/').join(sep)}${sep}`)) {
      return pkg;
    }
  }
  return null;
}

const surfaceSpecifiers: Readonly<Record<string, { readonly version: string; readonly exports: readonly string[] }>> =
  surface.specifiers;

export function knModule(options: ModuleOptions): Plugin {
  if (!MODULE_ID.test(options.id) || RESERVED_IDS.has(options.id)) {
    throw new Error(
      `knModule: ${options.id} is not a module id (the grammar, and not kn, core, shell, tenant or label)`,
    );
  }
  const isolated = options.isolated === true;
  // An isolated bundle shares nothing: every import is bundled (spec p4/14 I4).
  const shared = new Set<string>(isolated ? [] : SHARED_SPECIFIERS);
  let root = '';
  let entry = '';
  /** Each isolated entry's virtual path (absolute: Vite resolves a lib entry from `root`). */
  const virtualEntries = new Map<string, Registration>();
  let check = false;
  let registered: Registration[] = [];
  let descriptors = new Map<string, Json>();
  return {
    name: 'kn-module',
    apply: 'build',
    enforce: 'post',
    config(config, env) {
      root = resolve(options.root ?? config.root ?? process.cwd());
      check = options.check ?? (process.argv.includes('--check') || process.env.KN_MODULE_CHECK === '1');
      entry = resolve(root, options.components);
      registered = registrations(
        readFileSync(entry, 'utf8'),
        options.id,
        options.components,
        isolated ? ISOLATED_API : SHELL_API,
      );
      descriptors = checkDescriptors(registered, readDescriptors(resolve(root, options.descriptors)), isolated);
      virtualEntries.clear();
      if (isolated) {
        for (const registration of registered) {
          virtualEntries.set(join(root, ISOLATED_ENTRIES, `${entryName(registration.key)}.js`), registration);
        }
        checkPackagedPlacements(
          dirname(resolve(root, options.componentsOut)),
          new Set(registered.map(({ key }) => key)),
        );
      }
      return {
        root,
        // A library build keeps `process.env.NODE_ENV` as written, and the browser has no `process`.
        define: { 'process.env.NODE_ENV': JSON.stringify(env.mode) },
        // The bundle ships no public dir and no CSS: its classes are in the shell's sheet.
        publicDir: false,
        build: {
          outDir: resolve(root, options.outDir),
          emptyOutDir: true,
          sourcemap: false,
          assetsInlineLimit: 0,
          modulePreload: false,
          lib: {
            // Isolated: one entry per expose, which imports the components entry and calls `serve`.
            entry: isolated
              ? Object.fromEntries([...virtualEntries].map(([path, { key }]) => [entryName(key), path]))
              : { components: entry },
            formats: ['es'],
          },
          rolldownOptions: {
            external: (id: string) => shared.has(id),
            output: {
              entryFileNames: 'assets/[name]-[hash].js',
              chunkFileNames: 'assets/[name]-[hash].js',
            },
          },
        },
      };
    },
    resolveId: {
      order: 'pre',
      handler(id) {
        return virtualEntries.has(id) ? id : null;
      },
    },
    load(id) {
      const registration = virtualEntries.get(id);
      if (registration === undefined) {
        return null;
      }
      return [
        `import { serve } from ${JSON.stringify(ISOLATED_API)};`,
        `import { ${registration.name} } from ${JSON.stringify(entry)};`,
        `serve(${registration.name});`,
        '',
      ].join('\n');
    },
    generateBundle(_output, bundle) {
      const chunks = Object.values(bundle).filter((file) => file.type === 'chunk');
      for (const file of Object.values(bundle)) {
        if (file.type === 'asset') {
          this.error(`the bundle emits ${file.fileName}: a module bundle ships JavaScript only`);
        }
      }
      const dirs = isolated ? new Map<string, string>() : sharedPackageDirs(root);
      const imported = new Map<string, Set<string>>();
      for (const chunk of chunks) {
        const { imports, problems } = sharedImports(chunk.code, shared);
        for (const problem of problems) {
          fail('M7', `${chunk.fileName}: ${problem}`);
        }
        if (chunk.dynamicImports.length > 0) {
          fail('M7', `${chunk.fileName}: a dynamic import() (spec p2/09a B8)`);
        }
        if (PROPS_SCHEMA.test(chunk.code)) {
          fail('M8', `${chunk.fileName} holds "propsSchema": a descriptor is a data file, never imported by code`);
        }
        if (isolated) {
          const outside = chunk.imports.filter((id) => bundle[id] === undefined).sort(byCodePoint);
          if (outside.length > 0) {
            fail(
              'I4',
              `${chunk.fileName} imports ${outside.join(', ')} (ISOLATED_SHARED); an isolated bundle shares nothing`,
            );
          }
          continue;
        }
        for (const id of chunk.moduleIds) {
          const pkg = sharedPackageOf(id, dirs);
          if (pkg !== null) {
            fail('M6', `${chunk.fileName} bundles ${id}: ${pkg} is on the shared list, so it comes from the shell`);
          }
        }
        for (const [source, names] of imports) {
          const all = imported.get(source) ?? new Set<string>();
          for (const name of names) {
            all.add(name);
          }
          imported.set(source, all);
        }
      }
      const sharedEntries: [string, { range: string; imports: string[] }][] = [];
      for (const [source, names] of [...imported].sort(([a], [b]) => byCodePoint(a, b))) {
        const contract = surfaceSpecifiers[source];
        if (contract === undefined) {
          fail('M5', `${source} is not on the module surface`);
        }
        const allowed = new Set((contract as { readonly exports: readonly string[] }).exports);
        const off = [...names].filter((name) => !allowed.has(name)).sort(byCodePoint);
        if (off.length > 0) {
          fail('M5', `${source} has no ${off.join(', ')} on the module surface`);
        }
        sharedEntries.push([
          source,
          {
            range: caretRange((contract as { readonly version: string }).version),
            imports: [...names].sort(byCodePoint),
          },
        ]);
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
      const exposes: ModuleBundleManifest['exposes'] = {};
      if (isolated) {
        for (const { key, name } of registered) {
          const own = chunks.find((chunk) => chunk.isEntry && chunk.name === entryName(key));
          if (own === undefined) {
            return this.error(`no entry chunk for ${key}`);
          }
          exposes[key] = {
            kind: 'block',
            file: own.fileName,
            export: name,
            imports: [...closure(own.fileName)].sort(byCodePoint),
          };
        }
      } else {
        const components = chunks.find((chunk) => chunk.isEntry && chunk.name === 'components');
        if (components === undefined) {
          return this.error('no entry chunk for the components entry');
        }
        const imports = [...closure(components.fileName)].sort(byCodePoint);
        for (const { key, name } of registered) {
          if (!components.exports.includes(name)) {
            fail('M1', `${components.fileName} does not export ${name}`);
          }
          const descriptor = descriptors.get(key);
          exposes[key] = {
            kind: descriptor === undefined ? 'block' : exposeKind(descriptor),
            file: components.fileName,
            export: name,
            imports,
          };
        }
      }
      const manifest: ModuleBundleManifest = {
        name: options.id,
        version: options.version,
        shared: Object.fromEntries(sharedEntries),
        exposes,
        files: Object.fromEntries(
          chunks.map((chunk) => [chunk.fileName, sri(chunk.code)] as const).sort(([a], [b]) => byCodePoint(a, b)),
        ),
      };
      this.emitFile({ type: 'asset', fileName: 'ui-manifest.json', source: canonicalPretty(manifest) });
      const records = componentsRecords(descriptors);
      const out = resolve(root, options.componentsOut);
      if (check) {
        const committed = existsSync(out) ? readFileSync(out, 'utf8') : null;
        if (committed !== records) {
          fail(
            'M9',
            `${options.componentsOut} is ${committed === null ? 'missing' : 'stale'}: run the build without --check`,
          );
        }
      } else {
        mkdirSync(dirname(out), { recursive: true });
        writeFileSync(out, records);
      }
    },
  };
}
