# Writing a module's UI

A Kelta Next module can ship screens and record actions that render inside the shell. This guide
is for the module's author. The design is kn-dev spec `specs/p4/08-module-ui.md`, and for a
module installed by URL `specs/p4/14-isolated-module-ui.md` ([Isolated UI](#isolated-ui)); where
this guide and the specs disagree, the specs win.

## What you install

Install the SDK packages from this repository as pnpm git dependencies by path, at one tag:

```json
{
  "dependencies": {
    "@kn/shell-api": "git+ssh://git@github.com/kelta-io/kn-sdk-web.git#vX.Y.Z&path:/packages/shell-api",
    "@kn/mfe-vite": "git+ssh://git@github.com/kelta-io/kn-sdk-web.git#vX.Y.Z&path:/packages/mfe-vite",
    "@kn/ui": "git+ssh://git@github.com/kelta-io/kn-sdk-web.git#vX.Y.Z&path:/packages/ui",
    "@kn/blocks": "git+ssh://git@github.com/kelta-io/kn-sdk-web.git#vX.Y.Z&path:/packages/blocks",
    "@kn/sdk": "git+ssh://git@github.com/kelta-io/kn-sdk-web.git#vX.Y.Z&path:/packages/sdk",
    "@kn/formula": "git+ssh://git@github.com/kelta-io/kn-sdk-web.git#vX.Y.Z&path:/packages/formula"
  }
}
```

Use the same `vX.Y.Z` for every package, with `react`, `react-dom`, `@tanstack/react-query` and
`vite` at the versions this repository's root `package.json` pins. `@kn/ui`, `@kn/blocks` and
`@kn/sdk` are there for their types and for tests: at run time every shared import comes from the
shell (below), never from your bundle. Each tag's release check (`scripts/release-check.mjs`)
installs these packages this way into a scratch module and builds it.

## The module surface

`ui/module-surface.json` in kn-protocol lists what a module may import from the shell: a set of
specifiers, and for each one a contract `version` and the exact names. A copy ships in
`@kn/mfe-vite` (`@kn/mfe-vite/module-surface.json`).

| Specifier | What |
|---|---|
| `react`, `react/jsx-runtime` | The component and hook API (no `lazy`: it needs a dynamic `import()`) |
| `@tanstack/react-query` | The query hooks |
| `@kn/ui`, `@kn/blocks` | The catalog's components, and `useT` |
| `@kn/sdk`, `@kn/sdk/react` | The request and error API, `useApi` and the record hooks |
| `@kn/shell-api` | `registerComponent` and the module hooks (below) |

The **surface version is the compatibility promise**, not the package version. Your bundle's
`ui-manifest.json` asks for `^<major>.<minor>` of the surface version it built against (for
example `^1.0`), so a routine kn-sdk-web release does not break your module. A name is only ever
removed with a new surface major.

Not on the surface: `react-dom`, `react-router`, `@kn/blocks/view-runtime`, `@kn/formula` and
`@kn/shell-api/setup` (first-party only). Your bundle may include any package that is not on the
shell's shared list (`SHARED_SPECIFIERS` in `@kn/mfe-vite`), such as `zod`, but never its own copy
of a shared one.

### `@kn/shell-api`

The root export is the module surface:

- `registerComponent(key, value)`, the types `ModuleComponent`, `ModuleComponentProps`,
  `RecordAction`, `RecordActionProps`;
- `useWorkspace()`, `usePermissions()`, `useRouteTable()`, `useNavigation()` (navigate by route
  name, never by path), `useCollections(scope)`;
- `mayOpen(row, held)` and `byOrderThenName`, and the types `RouteRow`, `RouteTable`,
  `Navigation`, `Workspace`, `CollectionSummary`.

Every hook throws outside the shell. `@kn/shell-api/setup` holds the shell's first-party members
(the provider, the issuer, copy, storage, the chrome parts); a module never imports it, and the
shell's import map refuses it under `/ui/modules/`.

Your copy is your package's `ui-messages` rows (keys under `module.<moduleId>.`), read with
`useT` from `@kn/ui`, like every first-party block's.

## Components: code plus a descriptor

A module component has two halves with one key, `<moduleId>.<name>`:

- **Code**, exported from one components entry with `registerComponent`:

  ```ts
  // src/components.ts
  import { registerComponent } from '@kn/shell-api';
  import { PlanCard } from './PlanCard.tsx';
  import { resendAction } from './resend.ts';

  export const planCard = registerComponent('acc-example.plan-card', PlanCard);
  export const resend = registerComponent('acc-example.resend', resendAction);
  ```

  A **block** is a React component (a function, or `memo`/`forwardRef`/`lazy`) that takes
  `ModuleComponentProps`: `testId` (put it on your root element), `nodeId`, `storageKey` (for what
  a browser keeps per node), `props` (resolved and already checked against your descriptor's
  `propsSchema`), `slots` (each filled slot's rendered children), `on` (the handlers of the events
  the view wires) and `pending`. A **record action** is a `RecordAction`: `{key, labelKey, visible?,
  Dialog}`, whose `key` is the registration's key and `labelKey` a `module.<moduleId>.…` message
  key. `registerComponent` returns a frozen `{key, kind, value}`, and the shell's loader checks
  that each export is exactly that value.

- **A descriptor**, a `component.v1` JSON file beside the code (`src/descriptors/<name>.json`):
  its props as JSON Schema in the props dialect, events, slots, test ids, a11y and placements
  (kn-dev spec p2/09). For a module component, `codeExport` and `bundle` are `null`, and
  `placements` is non-empty and holds only `view`, `slot` and `record-action`; `record-action`
  comes alone. Code never imports a descriptor: it is data for the view builder and the catalog,
  and no chunk may carry one.

Views, slot assignments and record details place your components by key, as they place
first-party blocks. Each component's files load only when a node that names one first renders.

**Versions.** Raise a descriptor's `version` when its contract (`propsSchema`, `events`, `slots`,
`placements`, `testIds`) changes. A breaking change (a removed prop, event, slot, placement or
test-id part, a changed root test id, a newly required prop, a narrowed type or enum) is refused
at any version on upgrade (`MODULE_COMPONENT_BREAKING`): tenants' views keep placing the old key.
Ship a new key for it, and keep the old one while views place it.

## Building: `knModule`

```ts
// vite.config.ts
import react from '@vitejs/plugin-react';
import { knModule } from '@kn/mfe-vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [
    react(),
    knModule({
      id: 'acc-example',
      version: '1.1.0',
      components: 'src/components.ts',
      descriptors: 'src/descriptors',
      outDir: 'dist/ui',
      componentsOut: 'package/records/components.json',
    }),
  ],
});
```

`vite build` writes the bundle (`dist/ui/ui-manifest.json` and `dist/ui/assets/*`) and your
package's `components` records (`package/records/components.json`, sorted by key). Commit the
records file. `vite build -- --check` (or `KN_MODULE_CHECK=1 vite build`) writes no records file
and fails when the committed one is stale: run it in CI.

The build fails with the check's number:

| # | Check |
|---|---|
| M1 | Every export of the components entry is `export const <name> = registerComponent('<literal key>', …)`, with `registerComponent` from `@kn/shell-api` |
| M2 | Each key starts with `<id>.`, matches the component key grammar, and is registered once |
| M3 | Each registered key has exactly one descriptor, and each descriptor one registration |
| M4 | Each descriptor validates against `component.v1` and follows the module rules above |
| M5 | Every shared import is a module-surface specifier and name |
| M6 | No module of a shared-list package is inside your bundle |
| M7 | No dynamic `import()`, and no namespace import or `export *` of a shared specifier |
| M8 | No chunk holds `"propsSchema"` |
| M9 | `componentsOut` equals a fresh generation (under `--check`) |

The bundle ships JavaScript only. Style with the catalog's token classes (`bg-bg`, `text-fg`, …):
they are in the shell's sheet, and your bundle ships no CSS.

## Publishing: `packModule`

Keep a source directory with `kn-module.src.json` (your manifest without digests), `package/`
and the `ui/` that `knModule` wrote:

```json
{
  "protocolVersion": 2,
  "id": "acc-example",
  "version": "1.1.0",
  "name": "Example",
  "tier": "tenant",
  "package": { "path": "kn-package.json" },
  "ui": { "manifest": { "path": "ui/ui-manifest.json" } }
}
```

Then `kn-module-pack <source> <out>` (or `packModule(source, out)` from `@kn/mfe-vite`) writes
`kn-module.json` with `package.sha256` and `ui.manifest.sha256` filled, `kn-package.json` (the
package document: every file below `package/`, sorted by path, as RFC 8785 canonical JSON) and
`ui/`. Its bytes equal kn-protocol's builder's. Any static host can serve `<out>`; the platform
fetches it once, checks every pin and serves it itself.

## What same-origin means

A module UI runs on the app origin only when the platform operator registered that version (or
the distribution seeds it). A version a tenant admin fetched by URL never runs there. On the app
origin your code runs **as whoever opens the page, with their full access**: it can read and
write through the API in the installing workspace; it can reach the session of every other
workspace that person is signed in to in this browser and refresh it through the issuer; and,
when a platform admin opens the page, it can call platform administration with that admin's
session. The module surface and `@kn/shell-api`'s subpaths are a compatibility contract and an
API shape, **not a boundary**. That is why registration is the operator's trust decision, and the
install's consent says so to the admin. Write your module accordingly: call only the API your
screens need, through `@kn/sdk`, as the signed-in user, and never reach for storage, tokens or
another workspace.

## Isolated UI

A version the operator did not register (a tenant admin installed it by URL) never runs on the
app origin. Its UI runs **isolated**: each placed block is its own `<iframe sandbox="allow-scripts">`
on the platform's isolated origin, a host that serves module UI and nothing else. The frame's
origin is opaque, so your code cannot read the shell's storage, cookies or DOM, and its CSP closes
the network: no `fetch`, no image or font from anywhere, no form, no worker. The frame talks to
the shell only through the bridge, `ui-bridge.v1` (kn-protocol `schemas/ui/ui-bridge.v1.schema.json`),
and the bridge offers only what the install's consent grants.

**What the frame gets:** the props the tenant's view gives the node, the theme (color scheme and
the `@kn/ui` token values, applied for you as CSS custom properties, `--kn-color-<token>`), the
locale and direction (set as `lang` and `dir` on the frame's root), and your module's own copy
(`module.<moduleId>.…`). **What it can do:** resize itself (the shell clamps the height to
8192 px), emit the events its descriptor declares, open your module's own pages by route name
(only after the person clicked or tabbed into the frame, once per focus), and call **your module's
own routes** (kn-dev spec p4/06) as the person using the page. **What it never gets:** a token, a
cookie, the person's or the tenant's id, the record API, setup, another module's routes or a URL
of its choosing. The module learns who called from its route call (`caller`), not from the frame.

So an isolated screen gets its data from your server: your route reads what your module's
principal may read, under the grants the admin consented to, and the edge and core check the
route's permission for the person first. The frame is your server's to begin with: whatever a
view passes into your block can reach it, which is why your own packaged views may give your
blocks only literal props and `$message` copy, and wire none of their events (I5).

Above every frame the shell draws a line your code cannot cover or remove: "Third-party module ·
{name} ({moduleId})". Never draw a sign-in form or anything that looks like the shell's own
prompts: the shell never asks for a password inside a page.

### Writing an isolated block

Import everything from `@kn/shell-api/isolated`; nothing else of the shell exists in the frame.

```ts
// src/components.ts
import { registerComponent } from '@kn/shell-api/isolated';
import { Chart } from './Chart.tsx';

export const chart = registerComponent('acc-example.chart', Chart);
```

```tsx
// src/Chart.tsx
import { type IsolatedComponentProps, useBridge, useModuleContext } from '@kn/shell-api/isolated';
import { useEffect, useState } from 'react';

export function Chart({ testId, props, emit }: IsolatedComponentProps<{ label?: string }>) {
  const bridge = useBridge();
  const { t } = useModuleContext();
  const [points, setPoints] = useState<number[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    bridge
      .call({ method: 'GET', path: '/series', query: [['label', props.label ?? '']], signal: controller.signal })
      .then(({ status, body }) => {
        if (status === 200) setPoints(JSON.parse(new TextDecoder().decode(body)));
      })
      .catch(() => {});
    return () => controller.abort();
  }, [bridge, props.label]);
  return (
    <button type="button" data-testid={testId} onClick={() => emit('selected', { count: points.length })}>
      {t('module.acc-example.chart.title')}
    </button>
  );
}
```

- `IsolatedComponentProps<P>`: `testId`, `props` and `emit(event, payload?)`. No slots, storage key
  or record form control: a frame has none.
- `useBridge()`: `call({method, path, query?, headers?, body?, signal?})` resolves with
  `{status, headers, body}` (`body` an `ArrayBuffer`; a `401` is a status like any other, and never
  signs the person out). `path` is relative to your route prefix (`/` for the prefix itself;
  `/`-led `pchar` segments, no dot segment, no encoded `/`, `\` or `.`), `query` a list of
  `[name, value]` pairs, `headers` only `content-type`, `accept` and `idempotency-key`, and a body
  only with `POST`, `PUT`, `PATCH` or `DELETE` (at most 1 MiB; an answer at most 4 MiB; 4 calls in
  flight; a `text/event-stream` answer is refused: poll instead). Aborting `signal` cancels the
  call. `navigate(route, params?)` opens one of your module's `ui-routes`. `emit(event, payload?)`
  is the same as the prop. A refusal rejects with a `BridgeError` whose `code` is the protocol's
  (`BRIDGE_NOT_ALLOWED`, `BRIDGE_BUSY`, `SESSION_ENDED`, …).
- `useModuleContext()`: `theme`, `locale`, `direction` and `t` (your copy, then `@kn/ui`'s);
  `useT` from `@kn/ui` reads the same copy.
- Style with inline styles or a `<style>` element your code creates (the frame's CSP allows
  inline styles; the shell's sheet is not there), and the `--kn-color-*` custom properties. Images
  only as `data:` or `blob:` URLs.

### Building an isolated bundle

Pass `isolated: true` to `knModule`:

```ts
knModule({
  id: 'acc-example',
  version: '1.0.0',
  components: 'src/components.ts',
  descriptors: 'src/descriptors',
  outDir: 'dist/ui',
  componentsOut: 'package/records/components.json',
  isolated: true,
});
```

The build bundles every import, `react` and `react-dom` included (`shared: {}`), and writes one
entry per block, which imports your components entry and calls `serve(<block>)`: the platform's
frame document loads that entry, pinned by its hash, and `serve` mounts your block into
`#kn-module-root` once the shell connects. It runs M1–M4 and M7–M9 as above (M1 with
`registerComponent` from `@kn/shell-api/isolated`), and these instead of M5 and M6:

| # | Check |
|---|---|
| I1 | No action: an isolated bundle exposes blocks only (a descriptor whose only placement is `record-action`) |
| I2 | No `record-action` placement: a frame cannot stand in a record page |
| I3 | No slots: a frame cannot hold the shell's children |
| I4 | No import outside the bundle: an isolated bundle shares nothing with the shell |
| I5 | Your packaged `ui-views` and `ui-slot-assignments` rows (beside `componentsOut`) give your blocks only literal props and `$message`, never `$source`, `$state`, `$route` or `$formula`, and wire none of their events |

kn-core runs the same checks when an admin plans the install, with the problems `ISOLATED_KIND`,
`ISOLATED_PLACEMENT`, `ISOLATED_SLOTS`, `ISOLATED_SHARED` and `ISOLATED_BINDING`.

**Your code is public.** Anyone with a frame's address can download your bundle, with no session.
Ship no secret in it: the frame holds nothing, and your server holds everything.

## The shell's CSP and Trusted Types

The shell's pages run under `script-src 'self'` and `require-trusted-types-for 'script'`, with
only the shell's `default` Trusted Types policy. That policy refuses scripts and script URLs and
passes only the shell's own style strings. So a module UI:

- renders through React only: no `innerHTML`, `outerHTML`, `insertAdjacentHTML`,
  `document.write`, `dangerouslySetInnerHTML`, or any other HTML sink;
- creates no `<script>` element, evaluates no code (`eval`, `new Function`, string timers) and
  loads nothing at run time: the shell's loader is the only thing that loads your files, each by
  its hash;
- loads no image, font or other resource from another origin.

A sink you use anyway throws in the browser, and the component renders the shell's failure state.

## Testing a module UI

- **Unit tests**: render your blocks with Vitest and Testing Library inside your own providers
  (`I18nProvider` from `@kn/ui`, `ApiProvider` from `@kn/sdk/react` over a fake `fetch`). The
  `@kn/shell-api` hooks need the shell's provider, so pass what your block reads as plain props
  where you can, or wrap it in a test double of the hook's module.
- **The build**: run `vite build -- --check` in CI, so M1–M9 (or, isolated, I1–I5) and a stale
  `components.json` fail the pull request.
- **An isolated block**: render it with Testing Library inside your own providers, or script the
  bridge: `serve` speaks `ui-bridge.v1` over a `MessageChannel`, so a test that posts `connect`
  and `init` from the frame's `parent` drives it as the shell does.
- **In a stack**: register the packed version on a local Kelta Next stack (`POST
  /api/admin/module-versions`), install it in a workspace, and place a component in a view. A
  component whose code fails to load renders `view-node-<id>-module-unavailable`; the rest of the
  page still works.
