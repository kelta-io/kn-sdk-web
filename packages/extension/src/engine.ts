// The platform's JavaScript engine under Node (kn-dev spec p4/11 → Guest SDKs): the vendored
// `engine/kn-js-engine.wasm`, a component of the world `kn:extension/js-engine@1.0.0`, transpiled
// with jco. A development aid, not the sandbox: jco runs the engine on Node's WebAssembly, with no
// fuel, no memory cap, no frozen clock and no NaN canonicalization.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

/** The pinned engine: `engine/SOURCE.md` names the same release and digest. */
export const ENGINE = {
  source: 'kelta-io/kn-sdk-rust',
  tag: 'v0.34.0',
  world: 'kn:extension/js-engine@1.0.0',
  sha256: 'ea8a2578f26a714da72ae9e158790db539e729096cece397087665b583840235',
} as const;

const ENGINE_FILE = new URL('../engine/kn-js-engine.wasm', import.meta.url);

/** A WIT `problem`, as jco passes it. */
export interface WitProblem {
  field?: string | undefined;
  code?: string | undefined;
  message: string;
}

/** The WIT `write` record, as jco passes it: `before`, `after` and `settings` are JSON texts. */
export interface WitWrite {
  capability: string;
  tenantId: string;
  collection: string;
  operation: 'create' | 'update' | 'delete';
  recordId: string | undefined;
  before: string | undefined;
  after: string | undefined;
  changed: string[];
  caller: { kind: 'user' | 'service' | 'platform-admin' | 'guest'; userId: string | undefined };
  changeSource: string;
  locale: string;
  now: string;
  settings: string;
}

export type WitSaveVerdict =
  | { tag: 'allow' }
  | { tag: 'change'; val: string }
  | { tag: 'reject'; val: WitProblem[] }
  | { tag: 'conflict'; val: WitProblem };

export type WitDeleteVerdict = Exclude<WitSaveVerdict, { tag: 'change' }>;

/** The WIT `js-error`: an export throws it. */
export interface WitJsError {
  tag: 'syntax' | 'exception' | 'invalid-result';
  val: string;
}

/** The WIT `read-error`: a host function throws it for jco to hand to the guest. */
export type WitReadError =
  | { tag: 'not-declared' | 'forbidden' | 'limit-exceeded' | 'unavailable' }
  | { tag: 'invalid-filter'; val: string };

/** The engine's imports the SDK supplies: `kn:extension/log` and `kn:extension/records`. */
export interface EngineHost {
  log(level: 'debug' | 'info' | 'warn' | 'error', message: string): void;
  /** A JSON text, or `undefined` for none. Throws a {@link WitReadError}. */
  get(collection: string, id: string): string | undefined;
  /** JSON texts. Throws a {@link WitReadError}. */
  find(collection: string, filter: string, limit: number): string[];
}

/** The exports of `kn:extension/javascript`. Each one throws on a `js-error`. */
export interface EngineInstance {
  compile(source: string): { bytecode: Uint8Array; exports: string[] };
  beforeSave(code: Uint8Array, write: WitWrite): WitSaveVerdict;
  beforeDelete(code: Uint8Array, write: WitWrite): WitDeleteVerdict;
  validate(code: Uint8Array, write: WitWrite): WitProblem[];
}

/** The loaded engine. `instantiate` gives a fresh instance: the platform runs each call in one. */
export interface Engine {
  instantiate(host: EngineHost): Promise<EngineInstance>;
}

interface Transpiled {
  instantiate(
    getCoreModule: (name: string) => WebAssembly.Module,
    imports: Record<string, unknown>,
  ): Promise<{ javascript: EngineInstance }>;
}

/** The engine's bytes. Throws unless their `sha256` is the pinned one. */
export function engineBytes(file: URL = ENGINE_FILE): Uint8Array {
  const bytes = readFileSync(file);
  const found = createHash('sha256').update(bytes).digest('hex');
  if (found !== ENGINE.sha256) {
    throw new Error(
      `engine/kn-js-engine.wasm has sha256 ${found}, not the pinned ${ENGINE.sha256} (${ENGINE.source} ${ENGINE.tag}): reinstall @kn/extension`,
    );
  }
  return bytes;
}

/**
 * The WASI imports. The engine links them and reads none for a bundle, apart from the wall clock
 * and randomness; like the platform, the SDK gives it no environment and no directory.
 */
async function wasi(): Promise<Record<string, unknown>> {
  const { cli, clocks, filesystem, io, random } = await import('@bytecodealliance/preview2-shim');
  return {
    'wasi:cli/environment': { getEnvironment: () => [], getArguments: () => [], initialCwd: () => undefined },
    'wasi:cli/exit': cli.exit,
    'wasi:cli/stderr': cli.stderr,
    'wasi:cli/stdin': cli.stdin,
    'wasi:cli/stdout': cli.stdout,
    'wasi:cli/terminal-input': cli.terminalInput,
    'wasi:cli/terminal-output': cli.terminalOutput,
    'wasi:cli/terminal-stderr': cli.terminalStderr,
    'wasi:cli/terminal-stdin': cli.terminalStdin,
    'wasi:cli/terminal-stdout': cli.terminalStdout,
    'wasi:clocks/monotonic-clock': clocks.monotonicClock,
    'wasi:clocks/wall-clock': clocks.wallClock,
    'wasi:filesystem/preopens': { getDirectories: () => [] },
    'wasi:filesystem/types': filesystem.types,
    'wasi:io/error': io.error,
    'wasi:io/streams': io.streams,
    'wasi:random/random': random.random,
  };
}

async function load(): Promise<Engine> {
  // Imported here, not at the top: jco is itself a wasm component, and a command line with a
  // usage error should not pay for loading it.
  const { transpileBytes } = await import('@bytecodealliance/jco-transpile');
  const imports = await wasi();
  const { files } = await transpileBytes(engineBytes(), {
    name: 'engine',
    instantiation: { tag: 'async' },
    emitTypescriptDeclarations: false,
    namespacedExports: false,
  });
  const file = (name: string): Uint8Array => {
    const found = files[name];
    if (found === undefined) {
      throw new Error(`jco gave no ${name} for the engine`);
    }
    return found;
  };
  // jco's output is one module with no import: it loads from memory, and nothing is written to disk.
  const script = `data:text/javascript;base64,${Buffer.from(file('engine.js')).toString('base64')}`;
  const transpiled = (await import(/* @vite-ignore */ script)) as Transpiled;
  const modules = new Map<string, WebAssembly.Module>();
  for (const name of Object.keys(files)) {
    if (name.endsWith('.wasm')) {
      modules.set(name, await WebAssembly.compile(file(name) as Uint8Array<ArrayBuffer>));
    }
  }
  const coreModule = (name: string): WebAssembly.Module => {
    const found = modules.get(name);
    if (found === undefined) {
      throw new Error(`the engine has no core module ${name}`);
    }
    return found;
  };
  return {
    async instantiate(host) {
      const root = await transpiled.instantiate(coreModule, {
        ...imports,
        'kn:extension/log': { write: host.log },
        'kn:extension/records': { get: host.get, find: host.find },
      });
      return root.javascript;
    },
  };
}

let loaded: Promise<Engine> | undefined;

/** The pinned engine, transpiled once per process. Rejects when the vendored file is not the pinned one. */
export function loadEngine(): Promise<Engine> {
  loaded ??= load();
  return loaded;
}
