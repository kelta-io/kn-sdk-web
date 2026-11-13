/**
 * The conformance stub as a bundle (kn-dev spec p4/11 → The conformance stub):
 * `packages/extension/stub/stub.js` is `stub.ts` bundled by `@kn/extension`'s own `bundle`, and
 * `stub.js.sha256` its digest. Both are committed: kn-protocol's `wit/vectors/`, kn-core's tests
 * and kn-dev's `acceptance/modules/fixtures/wasm/` vendor them.
 *
 *   node scripts/extension-stub.ts --write   # rebuild stub.js and stub.js.sha256
 *   node scripts/extension-stub.ts           # exit 1 when either differs from a fresh build
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { bundle } from '../packages/extension/src/bundle.ts';

const file = (name: string): string => fileURLToPath(new URL(`../packages/extension/stub/${name}`, import.meta.url));

/** The files `stub/` must hold beside `stub.ts`: name → text. */
export async function expectedStub(): Promise<Map<string, string>> {
  const built = await bundle(file('stub.ts'));
  return new Map([
    ['stub.js', built.code],
    ['stub.js.sha256', `${built.sha256}\n`],
  ]);
}

/** Each name whose committed text differs from a fresh build. */
export async function staleStub(): Promise<string[]> {
  return [...(await expectedStub())]
    .filter(([name, text]) => !existsSync(file(name)) || readFileSync(file(name), 'utf8') !== text)
    .map(([name]) => name);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.argv.includes('--write')) {
    for (const [name, text] of await expectedStub()) {
      writeFileSync(file(name), text);
    }
  } else {
    const stale = await staleStub();
    if (stale.length > 0) {
      console.error(
        `packages/extension/stub is stale (${stale.join(', ')}): run node scripts/extension-stub.ts --write`,
      );
      process.exit(1);
    }
  }
}
