/**
 * `@kn/extension`'s committed JavaScript (kn-dev spec p4/11 → Guest SDKs). Node runs the bin
 * `kn-extension` and `@kn/extension/testing` from a git-installed copy, and the bundler reads
 * `defineExtension` from it, so `packages/extension/node/` holds `src/` as JavaScript
 * (`scripts/package-node.ts`).
 *
 *   node scripts/extension-node.ts --write   # regenerate node/
 *   node scripts/extension-node.ts           # exit 1 when node/ differs from a fresh generation
 */
import { packageNode } from './package-node.ts';

const node = packageNode('extension', 'extension-node.ts');

/** Each name whose committed text differs from a fresh generation, missing and extra ones too. */
export const staleNode = node.stale;

if (import.meta.url === `file://${process.argv[1]}`) {
  node.main(process.argv.slice(2));
}
