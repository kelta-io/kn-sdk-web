/**
 * `@kn/mfe-vite`'s committed JavaScript (kn-dev spec p4/08 C19, C23). A consumer's `vite.config.ts`
 * imports `@kn/mfe-vite` through Node, and Node strips no TypeScript under `node_modules`
 * (`ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING`), so a git-installed copy needs JavaScript. Each
 * `packages/mfe-vite/src/*.ts` (tests excepted) becomes `node/<name>.js` (types erased, relative
 * `.ts` imports rewritten to `.js`), and each `src/*.json` is copied beside it. Types stay the
 * source's (`exports` → `types`). `scripts/package-node.ts` does the work.
 *
 *   node scripts/mfe-vite-node.ts --write   # regenerate node/
 *   node scripts/mfe-vite-node.ts           # exit 1 when node/ differs from a fresh generation
 */
import { packageNode } from './package-node.ts';

const node = packageNode('mfe-vite', 'mfe-vite-node.ts');

export const SOURCE = node.source;
export const NODE_DIR = node.nodeDir;
/** The files `node/` must hold: name → text. */
export const expectedNode = node.expected;
/** The files `node/` holds now. */
export const currentNode = node.current;
/** Each name whose committed text differs from a fresh generation, missing and extra ones too. */
export const staleNode = node.stale;

if (import.meta.url === `file://${process.argv[1]}`) {
  node.main(process.argv.slice(2));
}
