# kn-sdk-web architecture (spec p1/11 → Catalog v0)

The contract is kn-dev `specs/p1/11-catalog-shell.md` (§Catalog v0, §Page components, §Errors,
§Sign-in → HTTP client). This page maps it onto the code.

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
| `http/destination.ts` | The destination rule: only `/api/…` paths, the `/{slug}` prefix added here, the app origin only; `links` values reduced to path and query after a same-origin and prefix check (`kind: 'refused'` otherwise, never fetched) |
| `http/client.ts` | `createApiClient`: headers, the timeout combined with the caller's signal, `Authorization` only with a session, the 401 refresh-once, `ETag` / `If-Match` |
| `http/retry.ts` | Read retries: 503, timeouts and network failures, at most 3, exponential backoff, `Retry-After` capped at 10 s |
| `http/errors.ts` | `ApiError` (the error envelope parsed once), `classifyError` (the §Errors table), `fieldErrors` (`source.pointer` → field) |
| `jsonapi.ts`, `query.ts`, `pages.ts` | JSON:API types and bodies; the `filter` / `sort` / `page` builders limited to spec 08's grammar; `fetchAllPages` over `links.next` (no snapshot: a row created or deleted between pages shifts the offsets), `fetchAllByKey` (keyset paging on a unique key, `filter[<key>][gt]`: each row once while the list changes; a whole list another client may change, e.g. collections, field types) |
| `hooks.ts`, `context.tsx` | `ApiProvider` / `useApi`; `useRecords`, `useRecord`, `useCollectionSchema`, `useFieldTypes`, `useCreateRecord`, `useUpdateRecord`, `useDeleteRecord` and their query keys |
| `protocol.ts` | Types vendored from kn-protocol's `@kn/protocol` (`scripts/vendor-protocol.sh`, which records the SHA) |

The client is the only code that holds a token. A change under `http/` is a security PR (rule
10).

## @kn/blocks

- `BlocksProvider` takes the shell's ports: `navigation` (`href`, `navigate`, optional
  `recordRoute` for reference links), `permissions` (`/api/me/permissions`), `recordActions`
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
- What a block may show comes from the collection schema (`GET /api/collections/{name}/schema`,
  kn-core v0.16.0): `readOnly`, `displayField`, `displayName`, `unique`, `immutable`, the checks.

## @kn/ui

- Tokens are CSS custom properties (`styles/tokens.css`, equal to `tokens.ts`, checked by a
  test); `styles/theme.css` maps them to Tailwind 4 classes. `applyTokens` writes through CSSOM,
  never a style element.
- i18n is a small message function: `createTranslate`, `I18nProvider`, `useT`, plurals through
  `Intl.PluralRules`. Each package exports its English messages (`uiMessages`,
  `blocksMessages`); the shell merges them.
