/**
 * `@kn/mfe-vite`'s committed JavaScript (kn-dev spec p4/08 C19, C23). A consumer's `vite.config.ts`
 * imports `@kn/mfe-vite` through Node, and Node strips no TypeScript under `node_modules`
 * (`ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING`), so a git-installed copy needs JavaScript. Each
 * `packages/mfe-vite/src/*.ts` (tests excepted) becomes `node/<name>.js` (types erased, relative
 * `.ts` imports rewritten to `.js`), and each `src/*.json` is copied beside it. Types stay the
 * source's (`exports` → `types`).
 *
 *   node scripts/mfe-vite-node.ts --write   # regenerate node/
 *   node scripts/mfe-vite-node.ts           # exit 1 when node/ differs from a fresh generation
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const packageRoot = fileURLToPath(new URL('../packages/mfe-vite/', import.meta.url));
export const SOURCE = join(packageRoot, 'src');
export const NODE_DIR = join(packageRoot, 'node');

const OPTIONS: ts.CompilerOptions = {
  target: ts.ScriptTarget.ES2023,
  module: ts.ModuleKind.ESNext,
  verbatimModuleSyntax: true,
  rewriteRelativeImportExtensions: true,
  removeComments: false,
  newLine: ts.NewLineKind.LineFeed,
};

/** The files `node/` must hold: name → text. */
export function expectedNode(): Map<string, string> {
  const out = new Map<string, string>();
  for (const name of readdirSync(SOURCE).sort()) {
    const text = readFileSync(join(SOURCE, name), 'utf8');
    if (name.endsWith('.json')) {
      out.set(name, text);
    } else if (name.endsWith('.ts') && !name.endsWith('.test.ts') && !name.endsWith('.d.ts')) {
      const { outputText, diagnostics } = ts.transpileModule(text, {
        compilerOptions: OPTIONS,
        fileName: name,
        reportDiagnostics: true,
      });
      if (diagnostics !== undefined && diagnostics.length > 0) {
        throw new Error(`${name}: ${ts.flattenDiagnosticMessageText(diagnostics[0]?.messageText ?? '', '\n')}`);
      }
      const header = `// Generated from src/${name} by scripts/mfe-vite-node.ts. Do not edit: change the source, then run it with --write.\n`;
      // A bin's `#!` stays the first line.
      const shebang = outputText.startsWith('#!') ? outputText.slice(0, outputText.indexOf('\n') + 1) : '';
      out.set(name.replace(/\.ts$/, '.js'), `${shebang}${header}${outputText.slice(shebang.length)}`);
    }
  }
  return out;
}

/** The files `node/` holds now. */
export function currentNode(): Map<string, string> {
  const out = new Map<string, string>();
  if (existsSync(NODE_DIR)) {
    for (const name of readdirSync(NODE_DIR).sort()) {
      out.set(name, readFileSync(join(NODE_DIR, name), 'utf8'));
    }
  }
  return out;
}

/** Each name whose committed text differs from a fresh generation, missing and extra ones too. */
export function staleNode(): string[] {
  const [expected, current] = [expectedNode(), currentNode()];
  return [...new Set([...expected.keys(), ...current.keys()])]
    .sort()
    .filter((name) => expected.get(name) !== current.get(name));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.argv.includes('--write')) {
    rmSync(NODE_DIR, { recursive: true, force: true });
    mkdirSync(NODE_DIR, { recursive: true });
    for (const [name, text] of expectedNode()) {
      // A bin (`#!`) stays executable.
      writeFileSync(join(NODE_DIR, name), text, { mode: text.startsWith('#!') ? 0o755 : 0o644 });
    }
  } else {
    const stale = staleNode();
    if (stale.length > 0) {
      console.error(`packages/mfe-vite/node is stale (${stale.join(', ')}): run node scripts/mfe-vite-node.ts --write`);
      process.exit(1);
    }
  }
}
