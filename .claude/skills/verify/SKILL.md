---
name: verify
description: Run kn-sdk-web's full local check (Biome, tsc, Vitest, build, browser checks) until it is green.
---

Run from the repo root, in order, with Node 24 (`.node-version`) and pnpm from `packageManager`
(`corepack enable`). Fix and re-run until every step passes.

```bash
pnpm install --frozen-lockfile
pnpm exec biome ci .
pnpm run typecheck
pnpm run test
pnpm run build
scripts/browser.sh          # the Browser job: CSP + Trusted Types, axe, visual, in the pinned image
```

A visual change fails `scripts/browser.sh`: look at `playwright-report/`, and only when the new
rendering is right run `scripts/browser.sh --update-snapshots` and say why in the PR (spec
p1/11 Q18). CI (kn-dev `.github/workflows/ts-ci.yml`) runs the same steps plus `pnpm audit`.
