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

The committed WASM cohort comes from coherent Core main
`098d126dc6df94f457bf35f8f4f2680aafde47fe` (v0.35.1): native main workflow `42523643065`
(successful) and WASM main workflow `42523637924`,
artifact `13634388116`. The strict candidate reader
verified exact main ancestry, actual checkout and successful attempt, artifact origin and
timestamps, the closed seven-file producer bundle, hashes and all 365 fixed vectors before
copying its six package assets/proofs. The private producer `package.json` is excluded.
The fresh producer emitted identical glue and conformance bytes and a new engine binary for
this Core release; the new source manifest is copied from that producer, never hand-relabeled.
The Private Node candidate needs successful TypeScript and Browser jobs on its exact main commit;
if a push's change detection skips them (observed for the Core 6292987 refresh merge), land a
follow-up change so a full CI run exists for the commit the candidate names.
The candidate verifier must also compare all six committed SDK Git blobs to this artifact;
this source refresh alone does not establish the complete Phase 2 deployed gate.
