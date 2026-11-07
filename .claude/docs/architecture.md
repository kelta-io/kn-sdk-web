# kn-sdk-web architecture (spec p1/11 → Catalog v0)

The contract is kn-dev `specs/p1/11-catalog-shell.md` (§Catalog v0, §Page components, §Errors,
§Sign-in → HTTP client), with the wire format of `specs/p2/40-jsonapi-conformance.md` (JSON:API
1.1 exactly). This page maps it onto the code.

## Layers

```
@kn/blocks  RecordList, RecordDetail, RecordForm, FieldValue, FieldControl, dialogs
    │  uses
@kn/sdk     hooks (TanStack Query) → JSON:API helpers → http/ client (security path)
@kn/ui      tokens, theme mode, i18n, icons, Radix primitives, layout
```

- `@kn/ui` knows nothing about the API. `@kn/sdk` knows nothing about React components except
  its provider and hooks. `@kn/blocks` combines them and holds every page-level rule of the
  record pages.
- Packages ship TypeScript source; kn-shell's Vite compiles them. Nothing is built or published
  (spec 11 §9: git dependencies at a pinned tag instead of GitHub Packages).

## @kn/sdk

| File | Owns |
|---|---|
| `http/destination.ts` | The destination rule: only `/api/…` paths, the `/{slug}` prefix added here, the app origin only; `links` values (path-absolute `/{slug}/api/…`, spec p2/40 D8) reduced to path and query after a same-origin and prefix check (`kind: 'refused'` otherwise, never fetched; a link without the slug too) |
| `http/client.ts` | `createApiClient`: `Accept: application/vnd.api+json` on every request and `Content-Type: application/vnd.api+json` on every body (spec p2/40 rule 2), a `2xx` body accepted only as `application/vnd.api+json` (`INVALID_RESPONSE` otherwise), `GET`/`POST`/`PATCH`/`DELETE` only (no `PUT`), the timeout combined with the caller's signal, `Authorization` only with a session, the 401 refresh-once, `ETag` / `If-Match`, `Location` |
| `http/retry.ts` | Read retries: 503, timeouts and network failures, at most 3, exponential backoff, `Retry-After` capped at 10 s |
| `http/errors.ts` | `ApiError` (the error envelope parsed once; `source` is `pointer`, `parameter` or `header`), `classifyError` (the §Errors table), `fieldErrors` (`/data/attributes/<f>` and `/data/relationships/<f>/…` → field) |
| `jsonapi.ts` | Document types (`JsonApiDocument`, `JsonApiListDocument` with `meta.page` and `self`/`first`/`last`/`prev`/`next`); records keep references, `createdBy` and `updatedBy` as relationships only (spec p2/40 D6): `fieldValue` reads a field from either member, `recordWrite` splits form values by the collection's reference fields, `resourceBody` builds `{data: {type, id?, attributes, relationships?}}`; `findIncluded` |
| `resources.ts` | The non-record endpoints as resources (spec p2/40 → Non-resource endpoints): `fetchMe` (`GET /api/me?include=permissions`: the `principals` resource and its `principal-permissions`), `fetchCollectionDefinition` (`GET /api/collection-definitions/{name}`), `createSettingValue` / `updateSettingValue` / `deleteSettingValue` (`/api/admin/setting-values`), `revertRecord` (`_revert`'s `metadata-reverts`, the record from `included`) |
| `query.ts`, `pages.ts` | The `filter` / `sort` / `page` builders limited to spec 08's grammar; `fetchAllPages` over `links.next` (no snapshot: a row created or deleted between pages shifts the offsets), `fetchAllByKey` (keyset paging on a unique key, `filter[<key>][gt]`: each row once while the list changes; a whole list another client may change, e.g. collections, field types) |
| `hooks.ts`, `context.tsx` | `ApiProvider` / `useApi`; `useRecords`, `useRecord`, `useCollectionSchema`, `useFieldTypes`, `useCreateRecord` / `useUpdateRecord` (a `RecordWrite`), `useDeleteRecord` (`confirmDestructive`) and their query keys |
| `protocol.ts` | Types vendored from kn-protocol's `@kn/protocol` (`scripts/vendor-protocol.sh`, which records the SHA) |

The client is the only code that holds a token. A change under `http/` is a security PR (rule
10).

## @kn/blocks

- `BlocksProvider` takes the shell's ports: `navigation` (`href`, `navigate`, optional
  `recordRoute` for reference links), `permissions` (`PrincipalPermissions`: the
  `principal-permissions` attributes of `/api/me?include=permissions`), `recordActions`
  (registry keys → dialogs), `fallbacks` (`Forbidden`, `NotFound`, rendered in place) and
  `settings` (`/api/me/settings` by key, the shell's boot load; optional: the blocks read
  `ui.map.*` from it).
- Blocks never know a path: they link by route name (`routes.{list,detail,new,edit}`) and the
  shell fills the parameters.
- Field rendering is data: `FieldControl` picks the control by the field type's `renderer` key
  and `FieldValue` the display by `formatter ?? renderer` (`field-types`; spec p2/05 D12), with
  `text` as the fallback. The keys are `RENDERERS` in `fields.ts`; see
  [`packages/blocks/README.md`](../../packages/blocks/README.md). A type's `companions`
  (`<field>_<suffix>` attributes, spec p2/05) come from the entry, never from the type key:
  `currency` binds its code input to the first one.
- Rich text is never HTML in the page (spec p2/05 D10): `html.ts` reads a value as data (a
  string tokenizer, no `DOMParser`, no `innerHTML`: both are Trusted Types sinks the shell
  refuses). `FieldValue` shows its text; the `rich_text` control (`RichTextEditor.tsx`, vanilla
  Lexical, loaded lazily) imports it from a detached document built element by element and
  pastes HTML the same way, so Lexical's clipboard parser (a `DOMParser` behind its own policy)
  never runs.
- The geolocation map is data (spec p2/05 D11, `map.ts`): `ui.map.image-url` is a URL template;
  the image shows on a record's detail only when every placeholder it names has a value, and
  falls back to the coordinates when it fails to load. No provider host is in code or tests
  (`maps.example.test`).
- What a block may show comes from the collection schema (the attributes of
  `GET /api/collection-definitions/{name}`, spec p2/40): `readOnly`, `displayField`,
  `displayName`, `unique`, `immutable`, the checks.
- Blocks read a field with `fieldValue` (a reference is a relationship) and write through
  `recordWrite(fields, values)`, so a reference always goes as `relationships.<f>.data`.

## Record pages (spec p2/34)

`kn.record-detail` reads the record once and hands it down through `RecordContext`;
`kn.record-form` hands its controls down through `RecordFormContext`. A section or rail cannot
know from metadata whether a child shows, since the child decides per caller, so `useHasContent`
reads the rendered tree and a `MutationObserver` keeps it current. The section stays mounted,
`hidden`. `RecordPageProvider` carries the host route's names and slot items;
`RecordPageChildren` clears the items under a record block, so a slot's view cannot nest itself.

## The view runtime (spec p2/29)

`@kn/blocks/view-runtime` renders one admitted `view-renders` document. It is a subpath of
`@kn/blocks`, so an application that shows no view loads none of it.

- **Admission.** `readView` asks `GET /api/ui-views/{name}/render` through `@kn/sdk`'s client, and
  `admittedView` refuses a document that fails `viewRenderProblems`, `structureProblems` or the
  document's own `effectiveLimits`. The caller (kn-shell) owns the admission gate; the runtime
  only renders what it is handed.
- **Lifetime.** `ViewRuntime` remounts on `principalKey`, name or `contentHash`: one
  `ViewController` per mount, so state, sources, dialogs and drafts of a previous principal end
  in the same commit that removes them.
- **Sources.** Control reads start at mount in dependency order; consumer reads start only for
  mounted consumers. A changed input raises the source's generation and aborts the read; a late
  answer of an old generation is dropped. Reads with one canonical input share one request, and
  `maxSourceConcurrency` holds the rest.
- **State.** Frozen, schema-checked, replaced whole. A value that fails its schema changes nothing.
- **Actions.** One event runs its actions in order and stops at the first failure. A remote action
  runs once; only the user's Retry sends it again. `invoke` reaches only the adapters the host
  passes in.
- **Faults.** A node's fault stays in the node: an error boundary per node, a visible placeholder
  for an unknown major, key or a `bundle: setup` key off a setup route.
- **Formula.** `$formula` runs on the shared `@kn/formula` engine, loaded on the first formula a
  view evaluates.

## Descriptors and the catalog (spec p2/09)

- Every exported component of `@kn/ui` and `@kn/blocks` has one `component.v1` descriptor in
  `src/descriptors/` (key `kn.<kebab export name>`): `propsSchema` (the JSON-able props in the
  props dialect, with `x-kn-ref`, `x-kn-bindable`, `x-kn-order`), `events` (`on<Name>`),
  `slots`, `testIds` (the root a block sets without a `testId` prop, and the parts it derives),
  `a11y`, `placements` (`route` for the three record pages; everything else code only until
  slice 29) and its own `version`.
- `@kn/ui/descriptors` and `@kn/blocks/descriptors` export them; `src/index.ts` never does, and
  Biome refuses a runtime import (K7). `pnpm run catalog` writes `packages/{ui,blocks}/catalog.json`
  (sorted by key, canonical pretty), which ship in the git dependency; kn-shell merges them, and
  core installs the merged file as the `components` collection.
- The checks: K1 (one descriptor per component export), K2 (valid `component.v1`, keys from
  export names; the schema is vendored in `packages/sdk/src/schemas/`), K3 (descriptor and
  TypeScript props agree, through the TypeScript compiler API), K4 (rendered test ids), K5 (fresh
  `catalog.json`), K6 (stories carry no a11y notes), K7 (no descriptor in a harness chunk), K8
  (versions against the latest tag). [`testing.md`](testing.md) says where each runs.

## @kn/ui

- Tokens are CSS custom properties (`styles/tokens.css`, equal to `tokens.ts`, checked by a
  test); `styles/theme.css` maps them to Tailwind 4 classes. `applyTokens` writes through CSSOM,
  never a style element.
- i18n is a small message function: `createTranslate`, `I18nProvider`, `useT`, plurals through
  `Intl.PluralRules`. Each package exports its English messages (`uiMessages`,
  `blocksMessages`); the shell merges them.

### Picklists (p2/15)

Collection descriptors carry resolved `picklist.values`, restriction, dependency and generated
operator/operand metadata. Controls offer active choices in server order, retain historical
inactive labels, and filter dependencies using the current form record. They never silently
clear dependent business data. Multi controls hold and submit native ordered string arrays;
unrestricted additions preserve exact strings, including commas. `FieldValue` resolves labels
through the same options and displays unknown strings verbatim. Setup-list permission is not
needed to render a record field. The server remains authoritative for membership/dependencies.

Structured SDK queries accept string arrays for `containsAny`/`containsAll` and multi `eq`/`neq`,
encoded as JSON arrays. Scalar equality remains literal, and `in` retains its separate CSV
contract. List filter controls use generated operand metadata instead of splitting picklist
machine values. Invalid JSON array input is indicated locally while retaining the previous
valid query. Type generation continues deriving multi record/write types from `type: array`
and `items: {type: string}`; picklist labels are annotations, never enum-narrowed record values.

### Formula editor (p2/16)

`@kn/blocks` exports `FormulaEditor` over generated protocol definitions and the normal
`records()` client. The host supplies immutable collection field metadata, sample values and
computed names. Checking is server-authoritative; scalar preview alone lazily imports the
`@kn/formula` peer. Computed dependencies use the checked server preview. The editor owns no
record fetch, ambient clock or field save. See the blocks README for the public contract.

The multi-page browser harness uses strict entry signatures so loading a lazy shared module
from the standalone formula proof cannot execute the catalog app's mount code. Both entries
keep the same CSP, external scripts and exact WASM artifact verification.

Computed values use generated collection `computed/readOnly/returnType` and generated resource
`meta.formulaErrors`; shared field rendering never evaluates formulas or loads WASM. Forms and
inline edit exclude computed/read-only values; list query affordances exclude unsupported
computed targets. The `useFieldTypes` facade also retains checked generated `storageType` and
`storageConfig.many` independently of renderer/formatter, so schema consumers never infer logical
storage from presentation. Missing legacy metadata remains undefined.

Schema code generation preserves anyOf branch unions (including exact computed decimal
number/string/null reads and nested nullable arrays). A `writeOnly` property (spec p2/21) is in the generated create and update types and not in the
read type. Generated readOnly computed properties
stay absent from create/update types; the actual Core87 dynamic property is a regression fixture.

For computed read attributes, required means present: an explicit null branch remains in the
read type even for required NUMBER/TEXT/BOOLEAN results. Ordinary attribute/write nullability
semantics stay unchanged.
