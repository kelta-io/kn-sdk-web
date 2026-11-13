// Runs a bundle on the pinned engine with stub host functions (kn-dev spec p4/11 → Guest SDKs:
// `kn-extension test`). A development aid, not the sandbox (→ `engine.ts`): a bundle that loops,
// recurses without end or allocates without end is not stopped here. The authoritative run is
// `kn-conformance` against a stack.
import {
  type EngineHost,
  type EngineInstance,
  loadEngine,
  type WitJsError,
  type WitProblem,
  type WitReadError,
  type WitWrite,
} from './engine.ts';
import type { Allow, Change, Conflict, LogLevel, Problem, ReadErrorName, Reject, WireRecord, Write } from './types.ts';

/** The exports a bundle may have. */
export const ENTRIES = ['beforeSave', 'beforeDelete', 'validate'] as const;
export type Entry = (typeof ENTRIES)[number];

/** A compiled bundle: which entries it exports. */
export interface CompiledBundle {
  exports: Entry[];
  /** QuickJS bytecode of the pinned engine. The platform never stores it; neither should you. */
  bytecode: Uint8Array;
}

/** One `log` line a call wrote. */
export interface LogLine {
  level: LogLevel;
  message: string;
}

/**
 * Why a call gave no answer, and what the platform answers for it.
 *
 * | `kind` | On the platform |
 * |---|---|
 * | `syntax` | `WASM_COMPONENT_INVALID` when the module version is fetched |
 * | `exception` | `422 MODULE_FAILED`, reason `trap` |
 * | `invalidResult` | `422 MODULE_FAILED`, reason `invalid-verdict` |
 * | `trap` | `422 MODULE_FAILED`, reason `trap`, `stack` or `memory` |
 */
export interface BundleError {
  kind: 'syntax' | 'exception' | 'invalidResult' | 'trap';
  message: string;
}

/** A verdict as the platform reads it: `undefined` has become `{allow: true}`. */
export type SaveAnswer = Allow | Change | Reject | Conflict;
export type DeleteAnswer = Allow | Reject | Conflict;

export type RunResult<T> = { ok: true; value: T; logs: LogLine[] } | { ok: false; error: BundleError; logs: LogLine[] };

/** What each entry answers. */
export interface Answers {
  beforeSave: SaveAnswer;
  beforeDelete: DeleteAnswer;
  validate: Problem[];
}

/** A read error a stub host function throws: the bundle catches an `Error` with this `name`. */
export class ReadError extends Error {
  override readonly name: ReadErrorName;

  constructor(name: ReadErrorName, message = '') {
    super(message);
    this.name = name;
  }
}

/** The stub `records` host functions. Each may throw a {@link ReadError}. */
export interface RecordsHost {
  get(collection: string, id: string): WireRecord | undefined;
  /** `limit` is 4294967295 when the bundle passed none: the platform clamps it to its own. */
  find(collection: string, filter: string, limit: number): WireRecord[];
}

export interface RunOptions<E extends Entry = Entry> {
  /** The export to call. Without it: `beforeDelete` for a delete, `beforeSave` otherwise. */
  entry?: E;
  /** The write. What is absent gets a default (→ {@link completeWrite}). */
  write?: Partial<Write>;
  /**
   * The records the stub host serves, by collection, each with its `id`. A collection that is not
   * a key reads as `notDeclared`, as one the capability's `reads` does not name. `find` matches
   * only `filter[field]=value` equality terms; another filter reads as `invalidFilter`. It gives
   * at most 50 records, the default of the platform's `wasm.write.max-read-records`.
   */
  records?: Readonly<Record<string, readonly WireRecord[]>>;
  /** Your own `records` host functions, in place of `records`. */
  recordsHost?: Partial<RecordsHost>;
}

const CODE = /^[A-Z][A-Z0-9_]{0,62}$/;
const MESSAGE_CHARS = 1000;
const NAME_BYTES = 64;
const FILTER_BYTES = 4096;
/** The default of the platform's `wasm.write.max-read-records`: a `find`'s `limit` is clamped to it. */
const READ_RECORDS = 50;

const READ_ERROR_CASES: Readonly<Record<ReadErrorName, WitReadError['tag']>> = {
  notDeclared: 'not-declared',
  forbidden: 'forbidden',
  limitExceeded: 'limit-exceeded',
  invalidFilter: 'invalid-filter',
  unavailable: 'unavailable',
};

/**
 * A whole `write` from a partial one. Defaults: the operation follows which of `before` and
 * `after` is there (`create` with neither), `after` is `{}` unless the write is a delete,
 * `changed` is `after`'s keys but `id`, sorted, the caller is a user, the change source `API`, the
 * locale `en`, `now` the current instant and `settings` `{}`.
 */
export function completeWrite(write: Partial<Write> = {}): Write {
  const operation =
    write.operation ?? (write.before === undefined ? 'create' : write.after === undefined ? 'delete' : 'update');
  const after = write.after ?? (operation === 'delete' ? undefined : {});
  const recordId = write.recordId ?? (operation === 'create' ? undefined : '00000000-0000-7000-8000-000000000002');
  return {
    capability: write.capability ?? 'test',
    tenantId: write.tenantId ?? '00000000-0000-7000-8000-000000000001',
    collection: write.collection ?? 'records',
    operation,
    ...(recordId === undefined ? {} : { recordId }),
    ...(write.before === undefined ? {} : { before: write.before }),
    ...(after === undefined ? {} : { after }),
    changed:
      write.changed ??
      Object.keys(after ?? {})
        .filter((field) => field !== 'id')
        .sort(),
    caller: write.caller ?? { kind: 'user', userId: '00000000-0000-7000-8000-000000000003' },
    changeSource: write.changeSource ?? 'API',
    locale: write.locale ?? 'en',
    now: write.now ?? new Date().toISOString().replace('Z', '000Z'),
    settings: write.settings ?? {},
  };
}

function witWrite(write: Write): WitWrite {
  return {
    capability: write.capability,
    tenantId: write.tenantId,
    collection: write.collection,
    operation: write.operation,
    recordId: write.recordId,
    before: write.before === undefined ? undefined : JSON.stringify(write.before),
    after: write.after === undefined ? undefined : JSON.stringify(write.after),
    changed: [...write.changed],
    caller: { kind: write.caller.kind, userId: write.caller.userId },
    changeSource: write.changeSource,
    locale: write.locale,
    now: write.now,
    settings: JSON.stringify(write.settings),
  };
}

/** `find` over a list: the `filter[field]=value` terms, as text equality. */
function matching(records: readonly WireRecord[], filter: string): WireRecord[] {
  const terms: [string, string][] = [];
  for (const [key, value] of new URLSearchParams(filter)) {
    const field = /^filter\[([^\][]+)\]$/.exec(key)?.[1];
    if (field === undefined) {
      throw new ReadError(
        'invalidFilter',
        `the stub host matches only filter[field]=value, not '${key}': pass recordsHost.find`,
      );
    }
    terms.push([field, value]);
  }
  return records.filter((record) =>
    terms.every(([field, value]) => {
      const found = record[field];
      return found !== undefined && found !== null && String(found) === value;
    }),
  );
}

function stubRecords(options: RunOptions): RecordsHost {
  const collection = (name: string): readonly WireRecord[] => {
    const found = Object.hasOwn(options.records ?? {}, name) ? options.records?.[name] : undefined;
    if (found === undefined) {
      throw new ReadError('notDeclared');
    }
    return found;
  };
  return {
    get: options.recordsHost?.get ?? ((name, id) => collection(name).find((record) => record.id === id)),
    find:
      options.recordsHost?.find ??
      ((name, filter, limit) => matching(collection(name), filter).slice(0, Math.min(limit, READ_RECORDS))),
  };
}

/** A thrown {@link ReadError} as the WIT `read-error` jco hands to the guest; anything else as it is. */
function readError(thrown: unknown): unknown {
  if (!(thrown instanceof ReadError)) {
    return thrown;
  }
  const tag = READ_ERROR_CASES[thrown.name];
  return tag === 'invalid-filter' ? { tag, val: thrown.message } : { tag };
}

const bytes = (text: string): number => new TextEncoder().encode(text).length;

/** The `log` and `records` imports: `logs` takes the lines, the protocol's size limits hold. */
function host(options: RunOptions, logs: LogLine[]): EngineHost {
  const records = stubRecords(options);
  const read = <T>(collection: string, run: () => T): T => {
    try {
      if (bytes(collection) > NAME_BYTES) {
        throw new ReadError('notDeclared');
      }
      return run();
    } catch (thrown) {
      throw readError(thrown);
    }
  };
  return {
    log: (level, message) => {
      logs.push({ level, message });
    },
    get: (collection, id) =>
      read(collection, () => {
        const found = bytes(id) > NAME_BYTES ? undefined : records.get(collection, id);
        return found === undefined ? undefined : JSON.stringify(found);
      }),
    find: (collection, filter, limit) =>
      read(collection, () => {
        if (bytes(filter) > FILTER_BYTES) {
          throw new ReadError('invalidFilter', `the filter is over ${FILTER_BYTES} bytes`);
        }
        return records.find(collection, filter, limit).map((record) => JSON.stringify(record));
      }),
  };
}

/** A caught value as a {@link BundleError}; rethrows what is neither the engine's error nor a trap. */
function bundleError(thrown: unknown): BundleError {
  // jco throws the `js-error` itself, or (with error wrapping) an `Error` whose `payload` it is.
  const error = thrown as (Partial<WitJsError> & { payload?: Partial<WitJsError> }) | null;
  const payload = error?.payload ?? error;
  if (typeof payload?.val === 'string') {
    if (payload.tag === 'syntax' || payload.tag === 'exception') {
      return { kind: payload.tag, message: payload.val };
    }
    if (payload.tag === 'invalid-result') {
      return { kind: 'invalidResult', message: payload.val };
    }
  }
  // A wasm trap, or the host's stack running out under a guest that recurses.
  if (thrown instanceof WebAssembly.RuntimeError || thrown instanceof RangeError) {
    return { kind: 'trap', message: thrown.message };
  }
  throw thrown;
}

class InvalidVerdict extends Error {}

/** A problem within the protocol constants; the platform refuses any other as `invalid-verdict`. */
function problem(found: WitProblem): Problem {
  if (found.message.length < 1 || [...found.message].length > MESSAGE_CHARS) {
    throw new InvalidVerdict(`a problem's 'message' has 1 to ${MESSAGE_CHARS} characters`);
  }
  if (found.code !== undefined && !CODE.test(found.code)) {
    throw new InvalidVerdict(`a problem's 'code' matches ${CODE.source}`);
  }
  return {
    ...(found.field === undefined ? {} : { field: found.field }),
    ...(found.code === undefined ? {} : { code: found.code }),
    message: found.message,
  };
}

function answer<E extends Entry>(engine: EngineInstance, entry: E, code: Uint8Array, write: WitWrite): Answers[E];
function answer(engine: EngineInstance, entry: Entry, code: Uint8Array, write: WitWrite): Answers[Entry] {
  if (entry === 'validate') {
    return engine.validate(code, write).map(problem);
  }
  const verdict = entry === 'beforeSave' ? engine.beforeSave(code, write) : engine.beforeDelete(code, write);
  switch (verdict.tag) {
    case 'allow':
      return { allow: true };
    case 'change':
      return { change: JSON.parse(verdict.val) };
    case 'reject':
      return { reject: verdict.val.map(problem) };
    case 'conflict':
      return { conflict: problem(verdict.val) };
  }
}

const isEntry = (name: string): name is Entry => (ENTRIES as readonly string[]).includes(name);

/**
 * Compiles a bundle on the pinned engine, as the platform does when it fetches a module version:
 * the source must be one ES module with no `import`. It runs none of the bundle.
 */
export async function compileBundle(source: string): Promise<RunResult<CompiledBundle>> {
  const logs: LogLine[] = [];
  const engine = await (await loadEngine()).instantiate(host({}, logs));
  try {
    const { bytecode, exports } = engine.compile(source);
    return { ok: true, value: { bytecode, exports: exports.filter(isEntry) }, logs };
  } catch (thrown) {
    return { ok: false, error: bundleError(thrown), logs };
  }
}

/**
 * Runs one export of a bundle for one write, in a fresh engine instance, and gives the answer the
 * platform would read: a missing export allows, or finds no problem.
 */
export async function runBundle<E extends Entry = 'beforeSave' | 'beforeDelete'>(
  source: string,
  options: RunOptions<E> = {},
): Promise<RunResult<Answers[E]>> {
  const compiled = await compileBundle(source);
  if (!compiled.ok) {
    return compiled;
  }
  const write = completeWrite(options.write);
  const entry = (options.entry ?? (write.operation === 'delete' ? 'beforeDelete' : 'beforeSave')) as E;
  const logs: LogLine[] = [];
  const engine = await (await loadEngine()).instantiate(host(options, logs));
  try {
    return { ok: true, value: answer(engine, entry, compiled.value.bytecode, witWrite(write)), logs };
  } catch (thrown) {
    if (thrown instanceof InvalidVerdict) {
      return { ok: false, error: { kind: 'invalidResult', message: `'${entry}': ${thrown.message}` }, logs };
    }
    return { ok: false, error: bundleError(thrown), logs };
  }
}
