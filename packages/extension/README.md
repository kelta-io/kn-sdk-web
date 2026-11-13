# @kn/extension

The JavaScript guest SDK of Kelta Next's wasm runtime (kn-dev spec p4/11). A module's
`runtime: wasm` capability (a before-save hook, a before-delete hook, a validator) may be written
in JavaScript or TypeScript. The platform does not run a component for it: it runs a **bundle**,
one UTF-8 ES module with no `import`, on its own JavaScript engine (QuickJS, in the wasm sandbox).

This package has:

- the TypeScript types of the JavaScript binding of the world `kn:extension/write@1.0.0`, and
  `defineExtension`;
- `kn-extension bundle`, which makes the bundle and prints its `sha256`;
- `kn-extension test`, which runs a bundle on the platform's pinned engine under Node.

No wasm toolchain is needed: Node 24 is all. The contract is kn-protocol `wit/README.md` →
JavaScript.

## Write an extension

One ES module that exports `beforeSave`, `beforeDelete` and `validate`. `defineExtension` types the
three and gives each one you do not write its default: allow the write, or no problems.

```ts
// src/discount.ts
import { defineExtension } from '@kn/extension';

// A type alias, not an interface: settings are a JSON object.
type Settings = { maxDiscount: number };

export const { beforeSave, beforeDelete, validate } = defineExtension<Settings>({
  beforeSave(write) {
    const discount = write.after?.discount;
    if (typeof discount === 'number' && discount > write.settings.maxDiscount) {
      return { reject: [{ field: 'discount', code: 'DISCOUNT_TOO_HIGH', message: 'The discount is over the limit' }] };
    }
    return { change: { checkedAt: new Date().toISOString() } };
  },

  validate(write) {
    const customer = kn.records.get('customers', String(write.after?.customer));
    return customer === undefined ? [{ field: 'customer', message: 'There is no such customer' }] : [];
  },
});
```

Always export all three names from that one line: the manifest's capability picks the function,
and `write.capability` is the capability's `key`, so one bundle may serve several.

### The argument

`write` is one record write as one capability sees it (`Write`): `capability`, `tenantId`,
`collection`, `operation` (`create`, `update`, `delete`), `recordId`, `before`, `after`, `changed`,
`caller` (`kind`, `userId`), `changeSource`, `locale`, `now` and `settings`. `before`, `after` and
`settings` are parsed objects; an absent option is `undefined`. A record is the JSON:API
`attributes` object the API would answer, plus `id`, with only the fields the install's service
principal may read.

### What a function returns

| Function | Returns |
|---|---|
| `beforeSave` | `undefined` or `{allow: true}`; `{change: {field: value}}`; `{reject: [problem, …]}`; `{conflict: problem}` |
| `beforeDelete` | the same, without `change` |
| `validate` | an array of problems |

A problem is `{field?, code?, message}`: `message` has 1 to 1000 characters, `code` matches
`^[A-Z][A-Z0-9_]{0,62}$`, and one verdict has at most 100 problems. A function may be `async`. Any
other returned value is an invalid verdict, and a thrown value fails the call: either way the write
answers `422 MODULE_FAILED`.

### What a bundle finds

- ECMAScript's built-ins as QuickJS has them: no `Intl`, locale arguments ignored, UTC.
- `kn.log(level, message)`, with `level` one of `debug`, `info`, `warn`, `error`; and
  `console.log`, `info`, `debug`, `warn` and `error`. They write lines for the platform operator.
- `kn.records.get(collection, id)`: the record, or `undefined`.
  `kn.records.find(collection, filter?, limit?)`: an array, in id order. `filter` is the record
  list's `filter[…]` query parameters, URL-encoded and joined with `&`. Both are synchronous, and
  read only the collections the capability's `reads` declares. A read error is thrown as an
  `Error` whose `name` is `notDeclared`, `forbidden`, `limitExceeded`, `invalidFilter` or
  `unavailable` (`isReadError(error)`).
- `Date.now()` and `new Date()` read the write's time, `write.now`. `Math.random` is seeded per
  call. Nothing survives a call.
- **Absent:** `fetch`, `XMLHttpRequest`, `WebSocket`, `require`, `process`, `WebAssembly`,
  `setTimeout`, `setInterval`, `performance`, `Intl`. There is no module loader: `import()` rejects
  with a `TypeError`.

Importing `@kn/extension` declares the global `kn` for TypeScript.

## Bundle it

```bash
kn-extension bundle <entry> --out <file.js>
```

```console
$ pnpm exec kn-extension bundle src/discount.ts --out dist/discount.js
dist/discount.js: 907 bytes, exports beforeSave, beforeDelete, validate
sha256: 1b3f083980f1beaee2a71ec36bfe7b50a375c78eab9be6af7a87483ce73743c0
```

`<entry>` and what it imports (JavaScript or TypeScript, your own modules and packages) become one
ES module with no `import`. Put the file in the module package and its `sha256` in the manifest's
`wasmComponents[]` entry, with `"type": "javascript"` and the world `kn:extension/write@1.0.0`.

- The bundler is rolldown at a pinned version, without minifying. The same sources and the same
  `@kn/extension` give the same bytes on every machine, so commit the lockfile.
- The command compiles the result on the pinned engine, as the platform does when it fetches a
  module version. It writes nothing and exits 1 when the bundle would keep an `import` (a package
  that does not resolve, a Node built-in, a URL), when the engine does not compile it, or when it
  exports none of the three functions.
- No `tsconfig.json` is read. Types are erased, not checked: run `tsc --noEmit` yourself.

Exit codes: 0 written, 1 no bundle, 2 usage.

## Test it on the platform's engine

```bash
kn-extension test <bundle.js> [--write <json file>] [--records <json file>] [--entry <name>]
```

It runs the bundle on the engine the platform runs (`engine/kn-js-engine.wasm`,
[`engine/SOURCE.md`](engine/SOURCE.md)) and prints each answer as JSON.

- `--write` holds the write, in the JavaScript binding. What is absent gets a default: the
  operation follows which of `before` and `after` is there (`create` with neither), `changed` is
  `after`'s keys, the caller is a user, `now` is the current instant, `settings` is `{}`.
- `--records` holds the records the stub host serves: `{"<collection>": [{"id": "…", …}]}`. A
  collection that is not a key reads as `notDeclared`. `find` matches only `filter[field]=value`
  terms and gives at most 50 records.
- `--entry` is `beforeSave`, `beforeDelete` or `validate`. Without it: `beforeDelete` for a delete,
  else `beforeSave` and `validate`, each if the bundle exports it.

```console
$ echo '{"after": {"discount": 30}, "settings": {"maxDiscount": 20}}' > write.json
$ pnpm exec kn-extension test dist/discount.js --write write.json --entry beforeSave
{
  "sha256": "1b3f0839…",
  "exports": ["beforeSave", "beforeDelete", "validate"],
  "write": { … },
  "calls": {
    "beforeSave": {
      "ok": true,
      "value": { "reject": [{ "field": "discount", "code": "DISCOUNT_TOO_HIGH", "message": "The discount is over the limit" }] },
      "logs": []
    }
  }
}
```

A call that gives no answer has `"ok": false` and an `error`:

| `error.kind` | What happened | On the platform |
|---|---|---|
| `syntax` | not one ES module without `import`, or a syntax error | `WASM_COMPONENT_INVALID` at fetch |
| `exception` | the function threw | `422 MODULE_FAILED`, `trap` |
| `invalidResult` | the returned value is no verdict, or a problem is outside the protocol constants | `422 MODULE_FAILED`, `invalid-verdict` |
| `trap` | the engine itself failed (its stack ran out, for one) | `422 MODULE_FAILED`, `trap`, `stack` or `memory` |

Exit codes: 0 every call answered, 1 a call gave no answer or the file is no bundle, 2 usage.

### In your own tests

`@kn/extension/testing` is the same thing as functions (Node only; a bundle never imports it):

```ts
import { bundle, ReadError, runBundle } from '@kn/extension/testing';

const { code, sha256, exports } = await bundle('src/discount.ts');

const result = await runBundle(code, {
  entry: 'beforeSave',
  write: { after: { discount: 30 }, settings: { maxDiscount: 20 } },
  records: { customers: [{ id: 'c1', name: 'Ada' }] },
});
// { ok: true, value: { reject: [{ field: 'discount', … }] }, logs: [] }

// Your own host functions, to answer a filter or a read error:
await runBundle(code, {
  entry: 'validate',
  recordsHost: {
    get() {
      throw new ReadError('forbidden');
    },
  },
});
```

`runBundle(source, {entry?, write?, records?, recordsHost?})` compiles the bundle and runs one
export in a fresh engine instance, as the platform does for each call. `compileBundle(source)`
gives the export list; `checkBundle(code)` is the check `bundle` ends with; `completeWrite(partial)`
gives the defaults; `ENGINE` names the pinned engine.

### A development aid, not the sandbox

`kn-extension test` and `runBundle` run the platform's own engine, so the language, the binding,
the globals and the verdict mapping are the platform's. They do not run it in the platform's
sandbox: the engine is transpiled with [jco](https://github.com/bytecodealliance/jco) and runs on
Node's WebAssembly. Under jco there is:

- **no fuel**: a bundle that loops forever hangs the test, where the platform ends the call;
- **no memory cap**: a bundle that allocates without end is stopped by Node, late, if at all;
- **no frozen clock**: `Date.now()` reads the machine's clock, not `write.now`;
- **no NaN canonicalization**, so a NaN's bit pattern may differ.

The stub host also knows no schema, no permission and no limit: it does not refuse a `change` to a
field outside the hook's `writes` or a problem at a field the collection lacks, and it counts no
reads. The authoritative run is `kn-conformance` against a stack.

## The conformance stub

[`stub/stub.ts`](stub/stub.ts) is the conformance stub as a bundle (spec p4/11 → The conformance
stub), written with `defineExtension`. [`stub/stub.js`](stub/stub.js) is its committed build and
`stub/stub.js.sha256` the digest: kn-protocol's `wit/vectors/`, kn-core's tests and kn-dev's
`acceptance/modules/fixtures/wasm/` vendor those bytes. Its hook and validator act on the written
record's `name`:

| `name` | Behavior |
|---|---|
| `allow`, or anything not below | allows |
| `change` | sets `note` to `"set by the stub"` |
| `reject` | rejects at `name`, code `STUB_REJECTED`, message `"The stub rejects this record"` |
| `conflict` | a conflict, code `STUB_CONFLICT` (on save and on delete) |
| `loop` | loops forever |
| `bomb` | allocates until refused |
| `deep` | recurses without end |
| `trap` | throws `Error("stub panic")` (on save and on delete) |
| `bad-verdict` | rejects at `no_such_field`, a field the collection lacks |
| `read` | `find`s on the collection named by the record's `code` (`""` without one); rejects with `"found <n>"`, or with the read error's WIT case (`not-declared`, …) |
| `clock` | sets `note` to `new Date().toISOString()` (milliseconds: a `Date` has no more) |
| `log` | writes one line at each level, then allows |
| `net` | calls `fetch` and rejects with the thrown error's name: `ReferenceError`, since there is no `fetch` |
| `keep` | allowed on save; its before-delete hook rejects, code `STUB_KEPT` |

The validator flags `code: "bad"` at `code`, with the code `STUB_BAD_CODE`.

`node scripts/extension-stub.ts --write` (from the repo root) rebuilds both files after a change to
`stub.ts`, the bundler pin or `defineExtension`; without `--write` it exits 1 when they are stale,
and `scripts/extension-node.test.ts` runs the same check. `test/run.test.ts` runs the stub on the
engine, except `loop`, `bomb` and `deep`: nothing under jco would end them.

## Inside this package

| Path | What |
|---|---|
| `src/index.ts`, `types.ts` | The bundle's entry: the types, the global `kn`, `defineExtension`, `isReadError`. No dependency |
| `src/testing.ts` | `@kn/extension/testing` |
| `src/bundle.ts` | `bundle`, `checkBundle` (rolldown, then the engine's `compile`) |
| `src/engine.ts` | The pinned engine: digest check, jco transpile in memory, a fresh instance per call |
| `src/run.ts` | `runBundle`, `compileBundle`, the stub `log` and `records` host |
| `src/cli.ts` | The bin `kn-extension` |
| `node/` | `src/` as JavaScript, committed: Node strips no TypeScript under `node_modules`. `node scripts/extension-node.ts --write` after a change under `src/` |
| `engine/` | The vendored engine, its digest and `SOURCE.md` |
| `stub/` | The conformance stub |
| `test/` | The tests and their fixtures |

Not a security path: a bundle runs only inside the platform's sandbox, and this package runs on the
author's machine. The engine is verified against its pinned `sha256` each time it loads.
