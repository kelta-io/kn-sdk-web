# kn-sdk-web — agent guide

Shared rules for every `kn-*` repo: [`kn-dev/CLAUDE.md`](https://github.com/kelta-io/kn-dev/blob/main/CLAUDE.md).
Read it first. This file adds what is specific to this repo. Spec: kn-dev
`specs/p1/11-catalog-shell.md` (Catalog v0).

**Security paths** (`.github/CODEOWNERS`, rule 10): `packages/sdk/src/http/**` (every token
passes through it), every `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml` and
`.github/`. A PR touching one starts with `**Security path (rule 10): needs Craig's review; do
not auto-merge.**`, never gets auto-merge, and is re-checked ~10 minutes after creation.
Everything else auto-merges. Adding a dependency touches a manifest: put it in its own small PR.

## Package map

| Package | Owns |
|---|---|
| `packages/ui` (`@kn/ui`) | Tokens (`tokens.ts`, `styles/tokens.css`, `styles/theme.css`: the Tailwind 4 theme), `applyTokens` (CSSOM, never a style element), messages and `t()`, the icon set, primitives (Radix wrappers), layout |
| `packages/sdk` (`@kn/sdk`) | `src/http/`: the HTTP client (destination rule, timeouts, retries, ETag, the error type); JSON:API reads and writes, the `filter`/`sort`/`page` builders (spec p1/08 grammar), React Query hooks; `protocol.ts`: types vendored from kn-protocol (`scripts/vendor-protocol.sh`) |
| `packages/blocks` (`@kn/blocks`) | `RecordList`, `RecordDetail`, `RecordForm`, `FieldValue`, `FieldControl`, `ConfirmDialog`, `RecordConflictDialog`, `SearchBox` |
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
  its keyboard behavior and ARIA pattern in the story's doc comment, a Vitest + Testing Library
  test. The browser checks run every story under the CSP and axe.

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
