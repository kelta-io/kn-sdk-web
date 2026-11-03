# @kn/formula

The optional, lazy formula facade runs the same bounded Rust engine in Node 24 and browsers. It has no React dependency. Importing the package does not initialize or fetch WASM.

```ts
import { initializeFormula } from '@kn/formula';
const engine = await initializeFormula();
const compiled = engine.compile('Amount + 1', {
  Amount: { type: 'NUMBER', nullable: false },
});
const value = engine.evaluate(compiled, { Amount: '9007199254740993' }, {
  now: '2026-11-03T00:30:00.123Z',
  tz: 'America/New_York',
}); // '9007199254740994'
compiled.dispose();
engine.dispose();
```

Use the server formula-check response environment and limits for previews. There is no ambient browser clock or timezone. Numbers with more than fifteen significant digits remain exact decimal strings. A schema declares numeric strings as numbers; schema-free calls use generic value types. All branches are checked statically; runtime field reads remain lazy.

Compiled handles belong to one engine instance and cannot be serialized or reused after disposal. Evaluation reads own data descriptors from one record snapshot, without invoking accessors, prototypes or `toJSON`. Failures contain redacted diagnostics. `evaluateBoolean` requires an actual boolean; `evaluateMany` returns ordered value/error results under one explicit environment.

The browser requires the approved shell CSP `script-src 'self' 'wasm-unsafe-eval'`, with Trusted Types retained. JavaScript `unsafe-eval` is not required. Bundlers must preserve the adjacent WASM asset. Node uses the committed JavaScript entry and adjacent exact WASM bytes; its public declarations compile without DOM or React types.

`runFormulaDiagnostics()` is an explicitly callable, bounded diagnostic over 365 fixed embedded vectors on independent runtime state. It accepts no user program, AST, bytecode, function registration or compiled handles. It is not a security-private export.

`wasm/manifest.json` records the exact Core source, toolchain, engine/tzdb versions and asset hashes; `conformance.json` records that artifact's Core workflow WASM proof. The external candidate verifier compares these Git blobs to the trusted Core main-push artifact. SDK tests independently run the shipped bytes through Node and the browser under CSP. Do not regenerate or strip assets after proving them.

Run `pnpm run build:formula-node` after facade changes and commit the generated Node entry/declarations. `pnpm run check:formula-node` verifies byte freshness; installed-package tests pack and install the actual package without React and check NodeNext declarations and exact asset hashes.

The current intermediate SDK consumer still ships the previously verified Core
`e2cbc5b9aab5fa5e4451c18304d67b11332e58ee` artifact recorded in the manifest. It does not
claim the final Phase 2 WASM cohort. After the installed component catalog reaches its
coherent Core main source, a separate refresh must compare all six committed WASM assets
and proofs against that exact source's successful main-push native and WASM workflows
using the strict candidate verifier before final candidate acceptance.
