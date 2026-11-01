# Testing kn-sdk-web

| Layer | Tool | Where | Runs in |
|---|---|---|---|
| Unit and component | Vitest + Testing Library (jsdom) | `packages/*/src/**/*.test.{ts,tsx}` | `pnpm run test`, CI TypeScript job |
| Stories under the shell CSP | Playwright over the story harness | `tests/browser/stories.spec.ts` | `scripts/browser.sh`, CI Browser job |
| Visual baselines | Playwright `toHaveScreenshot` | `tests/browser/stories.spec.ts-snapshots/` | same |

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
