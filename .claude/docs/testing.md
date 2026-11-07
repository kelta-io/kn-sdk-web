# Testing kn-sdk-web

| Layer | Tool | Where | Runs in |
|---|---|---|---|
| Unit and component | Vitest + Testing Library (jsdom) | `packages/*/src/**/*.test.{ts,tsx}` | `pnpm run test`, CI TypeScript job |
| Stories under the shell CSP | Playwright over the story harness | `tests/browser/stories.spec.ts` | `scripts/browser.sh`, CI Browser job |
| Visual baselines | Playwright `toHaveScreenshot` | `tests/browser/stories.spec.ts-snapshots/` | same |
| Descriptors (spec p2/09) | Vitest + the TypeScript compiler API, ajv 2020 | `packages/{ui,blocks}/src/descriptors/descriptors.test.ts` (K1–K4, K6, through `scripts/descriptor-suite.tsx`), `scripts/catalog.test.ts` (K5), `scripts/catalog-versions.test.ts` (K8) | `pnpm run test` |
| No descriptor in runtime code | Biome `noRestrictedImports`; `scripts/check-harness.ts` | `biome.json`; `tests/browser/harness.spec.ts` | `biome ci`, `pnpm run build`, Browser job |

- **K3** builds a TypeScript program of the package's `src/index.ts` and compares each
  descriptor with its component's props: every schema prop exists with a compatible type and the
  same required-ness; every prop the package declares itself (not DOM attributes, `testId`,
  `className`, `id`, `aria-*`) is a schema prop, an event's `on<Name>`, a slot, or listed as code
  only (`codeOnly` in the package's test, with its reason).
- **K4** renders every story of a file that names components (`meta.components`) and checks each
  `data-testid` is a listed descriptor's root or part, or a literal the story or its providers
  pass; a descriptor with a root must render it.
- **K8** reads `catalog.json` at the latest `v*` tag (`git fetch --depth=1` of the tags when the
  checkout has none, as CI's shallow one). A release without catalogs is an empty released baseline. Unreleased entries must begin
  at1.0.0 in actual first-parent catalog history and obey semver on every later public transition
  and working-tree edit. Missing/shallow history is fetched explicitly or fails closed. Temporary
  Git-repository canaries cover introduction, no-bump/breaking changes, synthetic merges and
  shallow/missing ancestry; no real release/tag is created.
- **Blocks** run against `packages/blocks/src/testing/fakeServer.ts`: the real
  `createApiClient` over a fake `fetch` that answers spec 08's routes (list grammar, `ETag` /
  `If-Match`, the confirmation flow) and the schema and `field-types` reads. Stories use the same
  fake, so a story and its test see the same server.
- **The HTTP client** tests take `fetch`, `sleep` and `random` as options: no real timers, no
  network.
- **The browser checks** build the harness (`harness/`), serve it with `vite preview` under the
  shell CSP (`harness/csp.ts`, `{issuerOrigin}` as `'self'`), register the Trusted Types
  `default` policy (`harness/trustedTypes.ts`), and for every story: no CSP or Trusted Types
  violation, no console error, no serious or critical axe finding (WCAG 2.0/2.1/2.2 A and AA).
  The token sheet and the five blocks also have light and dark baselines.
- Run them in the pinned Playwright image only (`scripts/browser.sh`): baselines differ across
  font stacks.
- A visual change: read `playwright-report/`, then `scripts/browser.sh --update-snapshots` only
  when the new rendering is right, and say why in the PR.

## View runtime

`packages/blocks/src/view-runtime/ViewRuntime.test.tsx` runs the real client over a scripted
`fetch` whose calls the test answers one by one, so it can land a late response after an abort.
`corpus.test.ts` runs kn-protocol's `view-corpus.v1.json` (vendored in `packages/sdk/src/schemas/`)
on the client's structural checks. Formula tests load the shipped WASM through
`formula/src/transport.ts`, since `@kn/formula`'s Node entry cannot read its file URL under jsdom.
