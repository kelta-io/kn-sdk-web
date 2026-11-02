# kn-sdk-web — agent guide

Shared rules for every `kn-*` repo: [`kn-dev/CLAUDE.md`](https://github.com/kelta-io/kn-dev/blob/main/CLAUDE.md).
Read it first. This file adds what is specific to this repo. Spec: kn-dev
`specs/p1/11-catalog-shell.md` (Catalog v0).

**Security paths** (`.github/CODEOWNERS`, rule 10): `packages/sdk/src/http/**` (every token
passes through it), every `package.json`, `pnpm-lock.yaml` and
`.github/`. A PR touching one starts with `**Security path (rule 10): needs Craig's review; do
not auto-merge.**`, never gets auto-merge, and is re-checked ~10 minutes after creation.
Everything else auto-merges. Adding a dependency touches a manifest: put it in its own small PR.

## Package map

| Package | Owns |
|---|---|
| `packages/ui` (`@kn/ui`) | Tokens (`tokens.ts`, `styles/tokens.css`, `styles/theme.css`: the Tailwind 4 theme), `applyTokens` (CSSOM, never a style element), theme mode (`theme.ts`: `kelta_theme_mode`, `data-theme`), `i18n.tsx` (`createTranslate`, `I18nProvider`, `useT`; plurals by `Intl.PluralRules`) and `uiMessages`, the icon set (`Icon.tsx`: lucide by name, unknown names → `DEFAULT_ICON`), primitives (Radix wrappers: `Button`, `form.tsx`, `Checkbox`/`Switch`, `Select`, `Combobox`, `Dialog`/`AlertDialog`, `overlays.tsx`, `display.tsx`, `Table`, `Toast`, `ErrorMessage`), layout (`layout.tsx`) |
| `packages/sdk` (`@kn/sdk`) | `src/http/`: the HTTP client (JSON:API 1.1 only, spec p2/40: `application/vnd.api+json` both ways, no `PUT`; destination rule, timeouts, retries, ETag, the error type and `classifyError`); `context.tsx` (`ApiProvider`, `useApi`), `jsonapi.ts` (document types; `fieldValue`, `recordWrite`, `resourceBody`: references are relationships only), `resources.ts` (`fetchMe`, `fetchCollectionDefinition`, the `setting-values` writes, `revertRecord`), `query.ts` (the `filter`/`sort`/`page` builders, spec p1/08 grammar), `pages.ts` (`fetchAllPages`; `fetchAllByKey`, keyset paging for a whole list that may change meanwhile), `hooks.ts` (React Query hooks and their `queryOptions` builders; keys from `recordKeys`, all starting `['kn', slug]`); `protocol.ts`: types vendored from kn-protocol (`scripts/vendor-protocol.sh`, which formats the copy with Biome) |
| `packages/blocks` (`@kn/blocks`) | `BlocksProvider` (`context.tsx`: navigation, permissions, record actions, fallbacks; `RouteLink`), `RecordList`, `RecordDetail`, `RecordForm`, `FieldValue`, `FieldControl`, `ConfirmDialog`, `RecordConflictDialog`, `SearchBox`, `blocksMessages`; `fields.ts` (`RENDERERS`, visible and editable fields, display value, control value conversion, companions and client checks), `hooks.ts` (renderer, formatter and companions from `field-types`, reference labels), `html.ts` (the inert rich-text reader), `RichTextEditor.tsx` (the lazy Lexical `rich_text` control), `map.ts` (the `ui.map.*` static map URL); `src/testing/` (not exported): an in-memory record API over the real client (`fakeServer.ts`), fixtures, `FakeBlocks` for stories and `renderBlock` for tests |
| `harness/` | The story harness: every `*.stories.tsx` under the shell CSP with the Trusted Types `default` policy (`harness/trustedTypes.ts`, equal to kn-shell's list) |
| `tests/browser/` | Playwright over the built harness: CSP and Trusted Types, axe, visual baselines |

Packages ship TypeScript source (`exports` → `src/index.ts`); the consumer's Vite compiles them.
kn-shell installs them as pnpm git dependencies at a pinned tag (`git+ssh://…/kn-sdk-web.git#vX.Y.Z&path:/packages/ui`),
with a read-only deploy key in its `KN_DEPLOY_KEYS`. Inside this workspace `@kn/blocks` sees
`@kn/ui` and `@kn/sdk` as peers (dev: `workspace:*`).

## Idioms

- Strings in catalog JSX are message keys (`useT()`); Biome's `noJsxLiterals` refuses raw text
  in `packages/{ui,blocks}/src/**/*.tsx` (stories and tests excepted).
- Colors, radii and fonts come from tokens (`bg-bg`, `text-fg`, `bg-primary`, …). The Biome
  plugin `biome/no-hex-colors.grit` refuses a hex color there.
- Every component takes `testId`; data blocks derive their parts' ids from the documented
  defaults (spec p1/11 → Catalog v0). No per-instance overrides.
- No component inserts a `<script>`, evaluates code, assigns `innerHTML`, or loads from another
  origin. A new Radix/library HTML sink must be added to the Trusted Types list here and in
  kn-shell `src/boot/trustedTypes.ts` in the same change.
- Each component: a Ladle story per state it has (default, empty, loading, error, disabled),
  its keyboard behavior and ARIA pattern in the story's doc comment (and `meta.a11y`), a Vitest +
  Testing Library test. The browser checks run every story under the CSP and axe. A story export
  must not shadow a global (`Error`, `Set`): Biome refuses it.
- Data blocks are tested and storied over `src/testing/fakeServer.ts` (the real `createApiClient`
  on a fake `fetch`), not msw: assert on `server.requests` (method, path, query, `If-Match`, body).
  It answers in spec p2/40's shapes (`415`, `409` `TYPE_CONFLICT`, references as relationships,
  `meta.page`, links with the slug); build fixture records with `fixtures.ts`' `resource()`.
- Blocks render their own `h1` (`PageHeader`): the collection's name, the record's display value,
  "New …" / "Edit …". The shell adds none on these pages.
- `messages.test.ts` in `ui` and `blocks` fails when a `t('…')` key has no message.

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
pnpm exec biome check --write .
pnpm ladle               # the docs: every story, http://localhost:61000
pnpm run harness         # the story harness in dev (no CSP); `?story=<id>`
scripts/browser.sh       # browser checks in the pinned Playwright image
scripts/vendor-protocol.sh   # refresh packages/sdk/src/protocol.ts from kn-protocol
```

## Releases

Bump the three packages' `version` (they move together in Phase 1), merge, tag `vX.Y.Z` on the
merge commit (never move a tag). kn-shell then bumps its three git dependencies to the tag
(a reviewed PR: its manifest is a security path).
