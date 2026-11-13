// The JavaScript binding of the world `kn:extension/write@1.0.0` (kn-protocol `wit/README.md` →
// JavaScript; kn-dev spec p4/11 → JavaScript). Types only: nothing here reaches a bundle.

/** A JSON value (RFC 8259, I-JSON). */
export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

/** A JSON object. */
export type JsonObject = { [key: string]: Json };

/**
 * A record: the JSON:API `attributes` object the API would answer for it, plus `id`. Values are in
 * wire form (numbers, dates as `YYYY-MM-DD`, date-times as RFC 3339, references as id strings). It
 * holds only the fields the install's service principal may read.
 */
export type WireRecord = JsonObject;

export type Operation = 'create' | 'update' | 'delete';

/** An approval's outcome carries the acting user (`user` or `platform-admin`). */
export type CallerKind = 'user' | 'service' | 'platform-admin' | 'guest';

export interface Caller {
  kind: CallerKind;
  /** The user id (a UUID); absent for `guest`. */
  userId?: string;
}

/** Whose writes run a capability. A later minor version of the world may add a value. */
export type ChangeSource = 'API' | 'WORKFLOW' | 'APPROVAL' | (string & {});

/** One record write, as one capability sees it. An absent option is `undefined`. */
export interface Write<Settings extends JsonObject = JsonObject> {
  /** The capability's `key` in the manifest: one bundle may serve several. */
  capability: string;
  tenantId: string;
  collection: string;
  operation: Operation;
  /** Absent on create. */
  recordId?: string;
  /** The stored record (update, delete). Absent on create. */
  before?: WireRecord;
  /** The record as it will be stored (create, update). Absent on delete. */
  after?: WireRecord;
  /** The fields this write sets or changes, sorted. Empty on delete. */
  changed: string[];
  caller: Caller;
  changeSource: ChangeSource;
  /** The caller's locale (BCP 47), for messages. */
  locale: string;
  /** The write's instant, RFC 3339 UTC with microseconds: what `Date.now()` reads on the platform. */
  now: string;
  /** The install's resolved module settings, key to value. */
  settings: Settings;
}

/** One reason a capability refuses a write. */
export interface Problem {
  /** A field of the collection; absent for the record as a whole. */
  field?: string;
  /** The module's own code, `^[A-Z][A-Z0-9_]{0,62}$`. */
  code?: string;
  /** Shown to the user: 1 to 1000 characters. */
  message: string;
}

/** Allow the write. Returning `undefined` says the same. */
export interface Allow {
  allow: true;
}

/** Allow, and set these fields. Only fields the hook's `writes` names. */
export interface Change {
  change: JsonObject;
}

/** Refuse the write: at most 100 problems. */
export interface Reject {
  reject: Problem[];
}

/** Refuse the write as a conflict with the stored state. */
export interface Conflict {
  conflict: Problem;
}

/** What `beforeSave` returns. Any other value is an invalid verdict. */
// biome-ignore lint/suspicious/noConfusingVoidType: a function with no `return` allows the write.
export type SaveVerdict = undefined | void | Allow | Change | Reject | Conflict;

/** What `beforeDelete` returns: a delete has nothing to change. */
// biome-ignore lint/suspicious/noConfusingVoidType: a function with no `return` allows the write.
export type DeleteVerdict = undefined | void | Allow | Reject | Conflict;

/** An exported function may be `async`: the engine takes what the promise settles to. */
export type MaybePromise<T> = T | Promise<T>;

/** What a bundle exports. A missing member allows the write, or finds no problem. */
export interface Extension<Settings extends JsonObject = JsonObject> {
  /** A hook with `beforeCreate` or `beforeUpdate`: called on create and update. */
  beforeSave?(write: Write<Settings>): MaybePromise<SaveVerdict>;
  /** A hook with `beforeDelete`: called on delete. */
  beforeDelete?(write: Write<Settings>): MaybePromise<DeleteVerdict>;
  /** A validator: called on create and update. */
  validate?(write: Write<Settings>): MaybePromise<Problem[]>;
}

/** The three exports of a bundle, each one present. */
export type DefinedExtension<Settings extends JsonObject = JsonObject> = Required<Extension<Settings>>;

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

/**
 * The `name` of the `Error` a `kn.records` read throws: the WIT `read-error` case in camelCase.
 * `invalidFilter`'s `message` says why.
 */
export type ReadErrorName = 'notDeclared' | 'forbidden' | 'limitExceeded' | 'invalidFilter' | 'unavailable';

/** The global `kn`: the host functions of the world. */
export interface Kn {
  /** One line for the platform operator. Another level throws a `TypeError`. */
  log(level: LogLevel, message: string): void;
  records: {
    /**
     * One record by id, as the install's service principal: `undefined` when it does not exist or
     * the principal cannot see it. Synchronous. Throws an `Error` named by {@link ReadErrorName}.
     */
    get(collection: string, id: string): WireRecord | undefined;
    /**
     * Up to `limit` records matching `filter`, in id order. `filter` is the record list's
     * `filter[…]` query parameters, URL-encoded and joined with `&`; without one every record
     * matches. Without `limit` the platform's applies. Synchronous. Throws like `get`.
     */
    find(collection: string, filter?: string, limit?: number): WireRecord[];
  };
}
