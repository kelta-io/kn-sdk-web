# kn-sdk-web — agent guide

Shared rules for every `kn-*` repo: [`kn-dev/CLAUDE.md`](https://github.com/kelta-io/kn-dev/blob/main/CLAUDE.md).
Read it first. This file adds what is specific to this repo. Specs: kn-dev
`specs/p1/11-catalog-shell.md` (Catalog v0), `specs/p2/09-component-catalog.md` (descriptors and
the generated catalog), `specs/p2/10-sdk.md` (typed records and schema generation), and
`specs/p4/11-wasm-runtime.md` → Guest SDKs (`@kn/extension`).

**Security paths** (`.github/CODEOWNERS`, shared rule 10): `packages/sdk/src/http/**`,
`packages/mfe-vite/**` and `packages/shell-api/**` (the module UI SDK, kn-dev spec p4/08 C19),
`packages/blocks/src/module-route-button/**` (the browser's host check of a module route's
redirect answer, kn-dev spec p4/12 C20, C30),
every `package.json`, `pnpm-lock.yaml` and `.github/`. Preserve CODEOWNERS and required
checks. The shared guide's Phase 2 exception and Craig's explicit green-CI merge authorization
apply during Phase 2; otherwise these paths require human review. Never merge pending/failing
checks. Per Craig’s updated 2026-11-03 instruction, larger coherent milestones may be tagged
and released after their integration tests pass; full Phase 2 completion still requires its gate.


## Package map

| Package | Owns |
|---|---|
| `packages/ui` (`@kn/ui`) | Tokens (`tokens.ts`, `styles/tokens.css`, `styles/theme.css`: the Tailwind 4 theme), `applyTokens` (CSSOM, never a style element), theme mode (`theme.ts`: `kelta_theme_mode`, `data-theme`), density (`density.ts`: `DENSITIES`, `applyDensity`, `data-density` on `<html>`; `tokens.css` sizes controls and table rows per value, `compact` or no attribute keeps the `:root` sizes; spec p2/23), `i18n.tsx` (`createTranslate`, `I18nProvider`, `useT`; plurals by `Intl.PluralRules`) and `uiMessages`, the icon set (`Icon.tsx`: lucide by name, unknown names → `DEFAULT_ICON`), primitives (Radix wrappers: `Button`, `form.tsx`, `Checkbox`/`Switch`, `Select`, `Combobox`, `Dialog`/`AlertDialog`, `overlays.tsx`, `display.tsx`, `Table`, `Toast`, `ErrorMessage`), layout (`layout.tsx`) |
| `packages/formula` (`@kn/formula`) | Optional lazy native/WASM facade (spec p2/16): explicit environment and limits, opaque disposable handles, fixed bounded diagnostics; no React. See its README for exact artifact provenance and Node generation. |
| `packages/sdk` (`@kn/sdk`) | `src/http/`: the HTTP client (JSON:API 1.1 only, spec p2/40: `application/vnd.api+json` both ways, no `PUT`; destination rule, timeouts, retries, ETag, the error type and `classifyError`), and `moduleRoute.ts`, the client's one call outside `/api/` (kn-dev spec p4/14 C15: `client.moduleRoute({method, path, query, headers, body, signal, maxBodyBytes})` to `/{slug}/modules/<moduleId>` and below only, refused before `fetch` otherwise; only `content-type`, `accept`, `idempotency-key`; any status returned as answered, a `401` included: no refresh after an answer, no resend, no retry, never `session.unauthorized()`; refreshes first only a JWT already past `exp`; no session or a failed refresh is `session-ended`, an event stream `unsupported`, a body past the limit `too-large`); `context.tsx` (`ApiProvider`, `useApi`), `jsonapi.ts` (document types; `fieldValue`, `recordWrite`, `resourceBody`: references are relationships only), `resources.ts` (`fetchMe`, `fetchCollectionDefinition`, the `setting-values` writes, `revertRecord`), `query.ts` (the `filter`/`sort`/`page` builders, spec p1/08 grammar), `pages.ts` (`fetchAllPages`; `fetchAllByKey`, keyset paging for a whole list that may change meanwhile), `hooks.ts` (React Query hooks and their `queryOptions` builders; keys from `recordKeys`, all starting `['kn', slug]`); `search.ts` (kn-dev spec p2/32: `search` over `GET /api/_search`, `fetchSearchIndexes`, `startSearchReindex`, `fetchSearchReindex`, `isReindexFinished`; no copy of the server's minimum query length, a failure is an `ApiError`, never an empty result); `bundle.ts` (kn-dev spec p2/36: `readBundle` reads a `*.kn-bundle.tgz` into a `config-plans` request's `files` and `bundle` with the bundle limits, regular files only and the closed manifest; `packBundle` packs a sealed export and seed records; `tar` is the deterministic ustar kn-protocol's vectors fix, copied as `bundle.vectors.json`); `protocol.ts`: types vendored from kn-protocol (`scripts/vendor-protocol.sh`, which formats the copy with Biome) |
| `packages/blocks` (`@kn/blocks`) | `BlocksProvider` (`context.tsx`: navigation, permissions, record actions, fallbacks; `RouteLink`), `RecordList` (with `views`, spec p2/28: `list/` holds URL state `state.ts`, the `list-views` API `views.ts`, the list settings and `ui.list.mode-choices` `settings.ts`, criteria and `_aggregate` `query.ts`, the shared `RecordTable`, `Pagination`, `ViewSelector`, `RecordListViews`, and the lazy `KanbanBoard`, `CalendarMonth` and `GalleryGrid`), `FilterBuilder`, `ColumnChooser`, `ListModePicker`, `RecordDetail`, `RecordForm`, the record page blocks (spec p2/34: `RecordSection`, `RecordField`, `RecordControl`, `RecordHeader`, `RelatedList`, `ActionButton`, `RecordPageProvider`, `record-page.tsx` for their contexts, `defaultRecordView` in `record-view.ts`), `FieldValue`, `FieldControl`, `FormulaEditor` (`formula/`: controlled metadata editor, authoritative checks, explicit lazy preview), `ThemeTokens` (`kn.theme-tokens`, spec p2/23: controlled theme colors per token and mode, contrast readout per `CONTRAST_PAIRS` pair, a preview scoped to its own element through `applyTokens`, a warning for a logo outside `imageOrigins`; calls no API), `ConfirmDialog`, `RecordConflictDialog`, `SearchBox`, `ModuleRouteButton` (`kn.module-route-button`, kn-dev spec p4/12 C20, `module-route-button/`: calls a module route listed in `BlocksProvider`'s `moduleRoutes` through the client's `moduleRoute` and navigates only to an `https` URL on a host the route declares, `redirect.ts`; a security path), `blocksMessages`; `fields.ts` (`RENDERERS`, visible and editable fields, display value, control value conversion, companions and client checks), `hooks.ts` (renderer, formatter and companions from `field-types`, reference labels), `html.ts` (the inert rich-text reader), `RichTextEditor.tsx` (the lazy Lexical `rich_text` control), `map.ts` (the `ui.map.*` static map URL); `src/testing/` (not exported): an in-memory record API over the real client (`fakeServer.ts`), fixtures, `FakeBlocks` for stories and `renderBlock` for tests |
| `packages/blocks/src/view-runtime/` (`@kn/blocks/view-runtime`) | The declarative view runtime (spec p2/29): `ViewRuntime` renders a `view-renders` document through `createViewRegistry()`; `controller.ts` owns state, sources, generations, visibility, dialogs and actions; `check.ts` is the client's structural validator (kn-protocol's corpus runs on it); `render.ts` reads and admits a render; `upgrade.ts` previews and applies a component upgrade. `compiled.json` is generated by `pnpm run catalog` |
| `packages/shell-api` (`@kn/shell-api`) | What a UI bundle reaches of the shell (kn-dev spec p2/09a, p4/08 C20; moved from kn-shell). The root (`index.ts`) is the module surface, exactly kn-protocol's `ui/module-surface.json` names for `@kn/shell-api` (`surface.test.ts`): `registerComponent` (`register.ts`, Annex E: a frozen `{key, kind, value}`, `block` for a function or `memo`/`forwardRef`/`lazy` component, `action` for a `RecordAction` of the same key, anything else throws), `useWorkspace`, `usePermissions`, `useRouteTable`, `useNavigation`, `useCollections`, `mayOpen`, `byOrderThenName` and the types (`ModuleComponent`, `ModuleComponentProps`, `RecordAction`, `RecordActionProps`, `RouteRow`, …). `@kn/shell-api/setup` (`setup.tsx`) holds the first-party members: `ShellApiProvider`, `useIssuer`, `useLocalStorage`, `useMessages`, `useRegionItems`, the chrome parts, `SetupHost`/`SetupOutlet` and `ViewBlocks` (the shell's module key resolution for a view a first-party bundle mounts, such as the view builder's preview, kn-dev spec p4/08 C10); it is on the shared list and never on the surface. `@kn/shell-api/isolated` (`src/isolated/`, kn-dev spec p4/14 C19, Annex B, E) is the frame side of `ui-bridge.v1`, which an isolated module bundles and nothing else imports: `protocol.ts` (the message shapes, `BRIDGE_LIMITS`, the frame side's checks of host messages), `serve.tsx` (`serve(...blocks)`: `hello` to `parent` with `"*"` every 100 ms until a port; `connect` only from `window.parent`, exact shape, exactly one port, once; mounts into `#kn-module-root`; `props`/`context` re-render; tokens as `--kn-color-*`, `lang`, `dir`; height by `ResizeObserver`; no storage, cookie or `parent` property but `postMessage`; `serveIn(scope, blocks)` is the testable core), `registerComponent` (blocks only), `useBridge` (`call`, `navigate`, `emit`; an aborted call sends `cancel` and gets no reply), `useModuleContext`, `IsolatedComponentProps`, `BridgeError`. `serve.test.ts` scripts the host and runs kn-protocol's `ui-bridge-vectors.json` (vendored in `@kn/sdk`'s `src/schemas/`). It is not on the shared list. `api.ts` is the one context the root and `setup` read (internal) |
| `packages/mfe-vite` (`@kn/mfe-vite`) | The Vite plugins of UI bundles (kn-dev spec p2/09a; moved from kn-shell, spec p4/08 C19): `knMfe` (a first-party bundle and its `ui-manifest.json`), `knShellHost` (the shell's facades, import map, CSP hash include and bundle map) and `shared.ts`'s `SHARED_SPECIFIERS`, the first-party shared list kn-shell's build reads; `module.ts`'s `knModule` (spec p4/08 C21, Annex E: reads the components entry's `registerComponent` exports and the descriptor JSON files, runs M1–M9 as `ModuleCheckError`s, writes `ui-manifest.json`, `assets/*` and the `components` records in canonical pretty form; `check`, `vite build -- --check` or `KN_MODULE_CHECK=1` only compares the records, M9; `isolated: true`, kn-dev spec p4/14 C19: every import bundled, `shared: {}`, one virtual entry per block that imports the components entry and calls `@kn/shell-api/isolated`'s `serve`, `registerComponent` from `@kn/shell-api/isolated`, M1–M4, M7–M9 and I1–I5, I5 reading the `ui-views`/`ui-slot-assignments` records beside `componentsOut`; `test/isolated.test.ts`); `pack.ts`'s `packModule` and the bin `kn-module-pack` (`pack-cli.ts`; C22: `kn-module.json` with both digests, the RFC 8785 package document, `ui/`). `src/module-surface.json` (export `./module-surface.json`), `src/component.v1.schema.json` and `src/config-type-schema.v1.schema.json` (M4) are vendored by `scripts/vendor-protocol.sh`, as is `test/vectors/` (kn-protocol's `modules/`, byte for byte, never formatted: `test/pack.test.ts` packs each one); `test/module.test.ts` builds a fixture module and fails it once per check. Build-time only; peer `vite`. A consumer's `vite.config.ts` loads it through Node, which strips no TypeScript under `node_modules`, so `exports` gives `types` → `src/` and `default` → the committed `node/*.js` (not `dist/`, which `.gitignore` drops): after a change under `src/`, run `node scripts/mfe-vite-node.ts --write` (`scripts/mfe-vite-node.test.ts` fails on a stale `node/`) |
| `packages/extension` (`@kn/extension`) | The JavaScript guest SDK of the wasm runtime (kn-dev spec p4/11 → Guest SDKs; contract: kn-protocol `wit/README.md` → JavaScript). `src/index.ts` and `types.ts` are what a bundle imports, with no dependency: the types of the JavaScript binding (`Write`, `Problem`, `SaveVerdict`, `DeleteVerdict`, the global `kn`, `ReadErrorName`), `defineExtension` (the three exports, a default for each one not written) and `isReadError`. `@kn/extension/testing` (`testing.ts`, Node only): `bundle` and `checkBundle` (`bundle.ts`: rolldown at a pinned version, no minifying, no path in the output, then the engine's `compile`; a kept `import` or no export is a `BundleFailure`), `runBundle`, `compileBundle`, `completeWrite`, `ReadError` (`run.ts`: one export in a fresh engine instance, stub `log` and `records`, the protocol constants on problems), `ENGINE` and `loadEngine` (`engine.ts`: the vendored `engine/kn-js-engine.wasm` checked against its pinned `sha256`, transpiled in memory with `@bytecodealliance/jco-transpile`, WASI from `preview2-shim` with no environment and no directory). The bin `kn-extension` (`cli.ts`): `bundle <entry> --out <file.js>` and `test <bundle.js> [--write] [--records] [--entry]`. A development aid, not the sandbox: under jco there is no fuel, no memory cap, no frozen clock and no NaN canonicalization, so no test runs the stub's `loop`, `bomb` or `deep`. `engine/SOURCE.md` names the kn-sdk-rust tag and says how to take a new engine (the one kn-core vendors). `stub/stub.ts` is the conformance stub; `stub/stub.js` and `stub.js.sha256` are its committed build, which kn-protocol's vectors, kn-core's tests and kn-dev's fixtures vendor: `node scripts/extension-stub.ts --write` after a change to it, the bundler pin or `defineExtension`. `node/` is `src/` as committed JavaScript, like `@kn/mfe-vite`'s: `node scripts/extension-node.ts --write` after a change under `src/` (`scripts/extension-node.test.ts` fails on a stale `node/` or stub). Tests are in `test/` (`// @vitest-environment node`), fixtures in `test/fixtures/`. Not a security path: a bundle runs only inside the platform's sandbox |
| `packages/{ui,blocks}/src/descriptors/` | One `component.v1` descriptor per exported component (spec p2/09: props as JSON Schema in the props dialect, events, slots, test ids, a11y, placements, version), typed `ComponentDescriptor`, collected in `index.ts` (`DESCRIPTORS`), exported as `@kn/ui/descriptors` / `@kn/blocks/descriptors`. Runtime code never imports them (Biome `noRestrictedImports`) |
| `packages/{ui,blocks}/catalog.json` | Generated by `pnpm run catalog`: the package's descriptors sorted by `key`, canonical pretty form; committed, shipped (`files`, export `./catalog.json`); kn-shell merges both into its `catalog/components.json` |
| `scripts/` | `catalog.ts` (generate, `--check`), `catalog-versions.ts` (K8 released baseline plus committed first-parent introduction/transition checks for unreleased entries; `contractChanges`, `breakingChanges` and `k8Verdict` pass kn-protocol's `component-compat-vectors.json`, vendored into `packages/sdk/src/schemas/`, spec p4/08 C17), `release-check.mjs` (spec p4/08 C23, `.github/workflows/release-check.yml` on each `v*` tag: the two SDK packages' versions equal the tag, `@kn/mfe-vite`'s `node/` is fresh and loads, and a scratch module installs the packages by git path at the tag (`--source file`: this checkout's directories) and builds and packs with `knModule` and `kn-module-pack`; the module author's guide is `docs/authoring/module-ui.md`), `package-node.ts` (a package's committed `node/` from its `src/`; `mfe-vite-node.ts` and `extension-node.ts` call it), `extension-stub.ts` (the conformance stub's committed bundle), `check-harness.ts` (K7: no descriptor in a built chunk), `descriptor-checks.ts` + `descriptor-suite.tsx` (K1–K4, K6, run by each package's `descriptors.test.ts`), `vendor-protocol.sh` (also vendors `component.v1`, the config type schema, `ui-theme-tokens.v1`, and `ui-bridge.v1` with its vectors and `ui-message-catalog.v1` into `packages/sdk/src/schemas/`; `ui/src/tokens.test.ts` holds `CONTRAST_PAIRS`, `LIGHT`/`DARK` and `COLOR_TOKENS` to the latter) |
| `harness/` | The story harness: every `*.stories.tsx` under the shell CSP with the Trusted Types `default` policy (`harness/trustedTypes.ts`, equal to kn-shell's list) |
| `tests/browser/` | Playwright over the built harness: CSP and Trusted Types, axe, visual baselines, no descriptor in a chunk (`harness.spec.ts`) |
| `.ladle/` | Ladle config; `DescriptorDoc.tsx`, the reference panel under each story: the descriptors its file names in `meta.components` |

Packages ship TypeScript source (`exports` → `src/index.ts`); the consumer's Vite compiles them.
kn-shell (and, from Phase 4, a module repo, for `@kn/shell-api` and `@kn/mfe-vite` too) installs them as pnpm git dependencies at a pinned tag (`git+ssh://…/kn-sdk-web.git#vX.Y.Z&path:/packages/ui`),
with a read-only deploy key in its `KN_DEPLOY_KEYS`. Inside this workspace `@kn/blocks` sees
`@kn/ui` and `@kn/sdk` as peers (dev: `workspace:*`).

## Typed SDK generation (Phase 2 slice 10, foundation)

- `@kn/sdk` exports `ResourceObject`, relationship identifiers, `CollectionTypes` and generated
  core record/create/update types. `@kn/sdk/codegen` exports the pure `generateTypes` function.
  Supply `{name, schema, schemaHash}` inputs; the generator does no I/O. Known core schema IDs
  are omitted; a newer core contract requires an SDK upgrade. Attribute requiredness controls
  outer nullability; array items retain their schema's nulls (including enum/unknown JSON/protocol
  projections). Read-only collections generate
  `never` writes. Descriptions and enum values are untrusted input and must stay escaped.
- `scripts/vendor-protocol.sh <checkout> <ref>` refreshes protocol types, the generated type-name
  table and core config schemas, then runs `scripts/sdk-core-types.ts`. The core freshness test
  regenerates those types. Keep their generated formatting: the Biome override disables only
  formatting/import organization; lint and TypeScript still check the output.
- `ResourceObject<T,A,R>` retains optional resource `meta` through the generated
  `RecordResource['meta']` contract, including `formulaErrors` and generated diagnostics.
  Bundled/generated/custom records, sparse selections and included resources share this type;
  it is distinct from document paging metadata and does not make metadata writable.
- `ref(type, id)`, `includedIndex(document)` and `related(document, resource, name)`
  resolve relationship linkage within a document without fetching. The index is nested by type
  then ID; missing/null or incomplete linkage resolves to undefined. To-many linkage preserves
  order, including an empty array. New typed `ResourceDocument`/`CollectionDocument` types
  describe records and collection pages; existing aliases stay during consumer migration.
- `query<C>(options)` writes typed JSON:API filters, sorting, sparse fieldsets, pagination,
  relationship includes and implementation parameters. Invalid comma-bearing `in` values,
  duplicate/empty sorting, non-positive paging and reserved parameters fail before fetch.
- `parseBaseUrl(url)` splits a secure workspace URL into `{origin, slug}`, refusing extra
  segments, userinfo, query/fragment and path normalization. The CLI uses this same parser.
- HTTP slice-10 rules: success bodies must have `data` or `meta` and no `errors`; error
  objects are read only for JSON:API media types. Origins require HTTPS except documented
  loopback hosts. Links require a path-absolute workspace API path or same-origin absolute URL.
  `tokenSession(token, onUnauthorized?)` provides a fixed PAT without refresh/retry. Error-object
  members derive from the vendored protocol type; query/header caller defects are classified
  separately from access and field errors.
- `schemasFromApi(client)` reads every collection-definitions page with only name/schema/hash
  fields; `schemasFromDir(dir)` reads `*.schema.json` by `x-kn-type`. Directory hashes follow
  core's canonical vectors, preserving numeric source tokens and sorting keys by code point.
- From the checkout: `pnpm --filter @kn/sdk types -- --schemas <dir> --out <file>` or
  `--base-url https://host/slug --out <file>` (PAT from `KN_TOKEN`, or `--token-env NAME`).
  `--check` never writes output and exits 1 for stale/missing types. Exit 2 is invalid usage
  or a missing token, checked before any request. Node 24 runs erasable TypeScript; publication
  uses built JS/kn-cli, since Node does not strip TypeScript under node_modules.
- `records(client, name)` exposes typed list/get/create/update/delete, page iteration and
  keyset reads for generated and unknown collections. Sparse fieldsets narrow attributes and
  relationships; writes control data.type/id and wrap linkage. Pass If-Match for conditional
  writes and confirmDestructive for destructive deletes. Pages follow checked links, capped at
  MAX_PAGES. Keyset reads support identity `id` as well as unique attribute keys.
- The core `@kn/sdk` entry has no React or Node runtime dependency. Import context/hooks from
  `@kn/sdk/react`; React and TanStack Query are optional peers. `useCollectionDefinition` replaces
  `useCollectionSchema`. Blocks use this same React entry so providers share one context.
- React record hooks use `records()` with structured `CollectionQuery` inputs and generated
  read/create/update types. Sparse reads have separate cache entries; mutations invalidate
  record variants and list prefixes. Reads forward React Query cancellation to the HTTP client.
  Record results retain status, Location and request ID alongside document/data/ETag.
- UI route/category record types come from generated core types, not handwritten protocol aliases.
  `AdminSettingValue` and its envelopes explicitly describe multi-scope admin setting APIs;
  tenant-only `SettingValuesRecord` stays generated from the collection schema. Manifest wire
  attribute projections are generated by protocol, preserving null optional fields.
- This is a source-only foundation, not completion of slice 10. Shell source-pin integration
  and integrated acceptance remain. Larger coherent milestones may be tagged/released after
  their integration tests pass (Craig’s updated 2026-11-03 instruction).

## Idioms

- `@kn/blocks` declares `@kn/formula` as a peer for the Phase 2 formula-editor
  integration. The source-exported editor needs its types during consumer builds, so this UI
  dependency is explicit; the pure `@kn/sdk` entry remains independent. Keep formula
  initialization behind the editor's explicit lazy boundary; package
  wiring must not fetch WASM or add React to the pure formula/SDK entries. The workspace dev
  dependency uses the same engine package, not a second implementation. This dependency
  wiring now supports the exported `FormulaEditor`; its parent owns metadata saving. See the blocks README for sample and computed-dependency preview contracts.

- Shared UI refresh (`kn-dev/specs/ops/ui-refresh.md`): neutral canvas and indigo tokens in both themes; tables own their keyboard-scrollable region and sticky header. Keep appearance in primitives so module and block consumers inherit it. The shell can preview sibling sources with `KN_SHELL_LOCAL_SDK` before a release.

- Strings in catalog JSX are message keys (`useT()`); Biome's `noJsxLiterals` refuses raw text
  in `packages/{ui,blocks}/src/**/*.tsx` (stories and tests excepted).
- Colors, radii and fonts come from tokens (`bg-bg`, `text-fg`, `bg-primary`, …). The Biome
  plugin `biome/no-hex-colors.grit` refuses a hex color there.
- Every component takes `testId`; data blocks derive their parts' ids from the documented
  defaults (spec p1/11 → Catalog v0). No per-instance overrides.
- No component inserts a `<script>`, evaluates code, assigns `innerHTML`, or loads from another
  origin. A new Radix/library HTML sink must be added to the Trusted Types list here and in
  kn-shell `src/boot/trustedTypes.ts` in the same change.
- **Every exported component has a descriptor** (spec p2/09, K1): `src/descriptors/<kebab name>.ts`,
  key `kn.<kebab export name>`, listed in `src/descriptors/index.ts`. Props are the JSON-able
  props only (callbacks are `events`, React nodes `slots`, `testId` is `testIds`); a code-only
  prop (a data source, a port) goes in the package test's `codeOnly` with its reason. Change a
  descriptor's contract (`propsSchema`, `events`, `slots`, `placements`, `testIds`) and raise its
  `version` (a removal, a newly required prop or a narrowed type or enum: the major); then
  `pnpm run catalog` and commit both `catalog.json` files.
- Each component: a Ladle story per state it has (default, empty, loading, error, disabled), a
  Vitest + Testing Library test. A story file names its components in `meta.components`; the
  keyboard behavior and ARIA pattern live once, in the descriptor's `a11y` (K6: no `meta.a11y`, no
  "Keyboard:" notes in stories), and Ladle shows them under the story. The browser checks run every story under the CSP and axe. A story export
  must not shadow a global (`Error`, `Set`): Biome refuses it.
- Data blocks are tested and storied over `src/testing/fakeServer.ts` (the real `createApiClient`
  on a fake `fetch`), not msw: assert on `server.requests` (method, path, query, `If-Match`, body).
  It answers in spec p2/40's shapes (`415`, `409` `TYPE_CONFLICT`, references as relationships,
  `meta.page`, links with the slug); build fixture records with `fixtures.ts`' `resource()`.
  A record's `ETag` is its `updatedAt` as unpadded base64url (kn-protocol `records.yaml`,
  `etagOf` in `@kn/sdk`): assert with `etagOfFixture(records, id)`. It also serves `list-views`,
  `_aggregate` and the caller's `/api/me/setting-values` (spec p2/28).
- A story under the harness CSP (`img-src 'self' data:`) loads no image from another origin: an
  `https://` image there is a CSP console error, which fails the browser run.
- Blocks render their own `h1` (`PageHeader`): the collection's name, the record's display value,
  "New …" / "Edit …". The shell adds none on these pages.
- `messages.test.ts` in `ui` and `blocks` fails when a `t('…')` key has no message.
- `JsonSchemaForm` widgets `field-names` (string array of field names) and `field-map` (object keyed by
  field name, one control per field type) list the fields of the `collection` prop, or of the plain
  string sibling an `x-kn-collection-from` names; with no collection they are JSON text (spec p3/13 C10).
- `JsonSchemaForm` widgets `template-key` (a select of the tenant's `message-templates` keys, each
  labelled with the name of the variant the default locale chooses, plus a "New template" link to
  `core.config.new` in a new tab; read again on window focus) and `template-variables` (one field per
  variable of that variant of the key its `x-kn-template-from` sibling names, so a host's
  `renderField` wraps each; a dynamic or absent key, a key without such a variant or unreadable
  templates leave JSON text) (kn-dev spec p3/10 C15). `templates.ts` chooses the variant as kn-notify
  does for a send without a locale: `users.locale.default` (read from `GET /api/admin/settings`), its
  language, then `notify.templates.default-locale`.

- Approvals in the app (kn-dev spec p3/12): `approvalState(record)` reads `meta.approval` (a
  hand-written type until kn-protocol's `records.yaml` serves it; then follow the generated
  `RecordResource['meta']`); `RecordDetail` shows `record-approval-badge` and honours
  `pending.locked`. `RecordList` fills `{"$user": "id"}` fixed values from `BlocksProvider`'s
  `userId` (none: empty, no read), takes relationship ids in `rowParams`, and holds its collection on
  `BlocksProvider`'s `realtime` wherever it renders. Timeline rows may title entries with
  `titleMessage`/`titleVariant` and add `detailField` (`entryTitle`, `@kn/ui`'s `useMessages`).
- View adapters get `(input, {client, confirm})`; `ADAPTER_CANCELLED` ends an event quietly.
  `createFlowAdapter()` is `flow.launch` (read, confirm, launch); the shell registers it.
- The view runtime never imports a descriptor or a catalog. `compiled.json` carries the
  validation keywords of each `view`-placed component, under `props`, so no `propsSchema` or
  description reaches a chunk (K7, B9). A new `view` component needs its descriptor placement, an
  implementation in `registry.tsx` and `pnpm run catalog`; `ViewRuntime.test.tsx` fails when the
  table and the registry disagree.
- `view` placement changes are contract changes: raise the descriptor's `version` (K8).

## Docs

`.claude/docs/`: [`architecture.md`](.claude/docs/architecture.md) (the layers and who owns
what), [`testing.md`](.claude/docs/testing.md) (unit, story and browser checks),
[`playbooks.md`](.claude/docs/playbooks.md) (add a primitive or a renderer, refresh the protocol
types, release).

## Commands

`/verify` runs everything. Node 24, pnpm 10 (`corepack enable`).

```bash
pnpm install
pnpm run test            # Vitest (jsdom) with coverage
pnpm run typecheck       # tsc --noEmit, one config for the workspace
pnpm run catalog         # regenerate packages/{ui,blocks}/catalog.json from the descriptors
pnpm run catalog:versions  # K8: component versions against the latest v* tag
pnpm exec biome check --write .
pnpm ladle               # the docs: every story, http://localhost:61000
pnpm run harness         # the story harness in dev (no CSP); `?story=<id>`
scripts/browser.sh       # browser checks in the pinned Playwright image
scripts/vendor-protocol.sh   # refresh packages/sdk/src/protocol.ts from kn-protocol
node scripts/extension-node.ts --write   # @kn/extension's node/ after a change under its src/
node scripts/extension-stub.ts --write   # then its stub/stub.js and stub.js.sha256
```

## Releases

Bump every package's `version` and their first-party peer ranges together for this
milestone. Preserve independent component descriptor versions unless their contracts change.
Merge the prepared source, pass its milestone integration, then tag `vX.Y.Z` on the
merge commit (never move a tag). kn-shell then bumps its three git dependencies to the tag
(a reviewed PR: its manifest is a security path) and regenerates its `catalog/components.json`
from the two `catalog.json` files (spec p2/09 → Releases and skew). The tag's `catalog.json` files
are K8's baseline for the next release.

## Enterprise density

The shared UI defaults to a compact enterprise workbench: 13px working text, 32px controls/data rows, 28px secondary actions, full-width work areas and restrained corners. CSS dimension tokens in @kn/ui own density; coarse-pointer devices receive larger controls. A user may pick `normal` or `comfortable` (`data-density`, spec p2/23); `compact` stays the default and the `:root` look. Preserve labels, visible focus, keyboard access and metadata-driven navigation. See kn-dev/specs/ops/ui-refresh.md.

## Node SDK candidates (Phase 2)

`pnpm run build:sdk-node` builds a local, private package under `build/sdk-node`, without tags,
publishing or a release. It bundles core/React/codegen/CLI entry points as ESM and emits real
TypeScript declarations; React and TanStack stay external optional peers. Build staging is
separate from the last successful candidate. `PROVENANCE.json` records the source commit and
whether source inputs are dirty. Final candidate validation must use clean, pinned source.

`npm pack ./build/sdk-node` makes an installable candidate. The installed-package regression
runs Node 24 against a real local HTTP server with neither React peer present, blocks Node
built-ins in the core import graph, compiles a strict NodeNext consumer without DOM globals,
and exercises the installed `kn-sdk-types` binary and no-write check mode. This is package
validation, not the integrated Phase 2 gate. Git/Vite source consumers keep the existing exports.

The main-only manual `node-candidate.yml` workflow verifies the selected full commit's current
main ancestry and actual TypeScript/Browser CI checkouts, then builds from that exact clean
source. Its installed-package test retains the same archive it installed only after all
Node/PAT/ETag, CLI and strict NodeNext checks succeed. The private Actions artifact includes
that archive, its checksum/clean provenance and source-CI proof. It is retained for 30 days;
an expired artifact must be rebuilt/reverified, never replaced by a version-only npm package.
No npm publication, Git tag or release is created. The workflow itself and integrated gate
must be verified separately; adding the workflow is not candidate or Phase 2 completion.

Unreleased component version changes still require the appropriate semver bump. K8 preserves
released-entry checks against the latest tag; a release-absent entry must have a real committed
first-parent introduction at1.0.0 and every later public transition must satisfy the same rules.
Shallow checkout history is fetched explicitly or verification fails, never guessed empty.
