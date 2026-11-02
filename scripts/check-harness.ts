/**
 * K7 (spec p2/09): the built harness holds no descriptor. Descriptors are admin-tool data; no
 * runtime chunk may carry one. A chunk fails when it holds the member `propsSchema` (quoted, as in
 * JSON, or bare, as a minifier writes an object key) or `kn.record-list`'s description, the
 * sentinel kn-dev's acceptance suite looks for in the shell's scripts.
 *
 *   node scripts/check-harness.ts [<dir>]     # default build/harness; part of `pnpm run build`
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { recordListDescriptor } from '../packages/blocks/src/descriptors/record-list.ts';

const MEMBER = /(^|[^A-Za-z0-9_$])["'`]?propsSchema["'`]?\s*:/;

/** Every `.js` file under `dir` holding a descriptor, with the reason. */
export function chunksWithDescriptors(dir: string): string[] {
  const sentinel = recordListDescriptor.description ?? '';
  const found: string[] = [];
  for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !/\.(c|m)?js$/.test(entry.name)) {
      continue;
    }
    const path = join(entry.parentPath, entry.name);
    const text = readFileSync(path, 'utf8');
    if (MEMBER.test(text)) {
      found.push(`${path}: holds propsSchema`);
    } else if (sentinel !== '' && text.includes(sentinel)) {
      found.push(`${path}: holds kn.record-list's description`);
    }
  }
  return found;
}

if (process.argv[1] === import.meta.filename) {
  const dir = process.argv[2] ?? join(import.meta.dirname, '../build/harness');
  const found = chunksWithDescriptors(dir);
  for (const line of found) {
    console.error(line);
  }
  if (found.length > 0) {
    console.error('a descriptor reached a runtime chunk (spec p2/09 K7)');
    process.exitCode = 1;
  } else {
    console.log(`no chunk under ${dir} holds a descriptor`);
  }
}
