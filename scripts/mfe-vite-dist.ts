/**
 * `@kn/mfe-vite`'s committed JavaScript (kn-dev spec p4/08 C19, C23). A consumer's `vite.config.ts`
 * imports `@kn/mfe-vite` through Node, and Node strips no TypeScript under `node_modules`
 * (`ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING`), so a git-installed copy needs JavaScript. Each
 * `packages/mfe-vite/src/*.ts` (tests excepted) becomes `dist/<name>.js` (types erased, relative
 * `.ts` imports rewritten to `.js`), and each `src/*.json` is copied beside it. Types stay the
 * source's (`exports` → `types`).
 *
 *   node scripts/mfe-vite-dist.ts --write   # regenerate dist/
 *   node scripts/mfe-vite-dist.ts           # exit 1 when dist/ differs from a fresh generation
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const packageRoot = fileURLToPath(new URL('../packages/mfe-vite/', import.meta.url));
export const SOURCE = join(packageRoot, 'src');
export const DIST = join(packageRoot, 'dist');

const OPTIONS: ts.CompilerOptions = {
  target: ts.ScriptTarget.ES2023,
  module: ts.ModuleKind.ESNext,
  verbatimModuleSyntax: true,
  rewriteRelativeImportExtensions: true,
  removeComments: false,
  newLine: ts.NewLineKind.LineFeed,
};

/** The files `dist/` must hold: name → text. */
export function expectedDist(): Map<string, string> {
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
      out.set(
        name.replace(/\.ts$/, '.js'),
        `// Generated from src/${name} by scripts/mfe-vite-dist.ts. Do not edit: change the source, then run it with --write.\n${outputText}`,
      );
    }
  }
  return out;
}

/** The files `dist/` holds now. */
export function currentDist(): Map<string, string> {
  const out = new Map<string, string>();
  if (existsSync(DIST)) {
    for (const name of readdirSync(DIST).sort()) {
      out.set(name, readFileSync(join(DIST, name), 'utf8'));
    }
  }
  return out;
}

/** Each name whose committed text differs from a fresh generation, missing and extra ones too. */
export function staleDist(): string[] {
  const [expected, current] = [expectedDist(), currentDist()];
  return [...new Set([...expected.keys(), ...current.keys()])]
    .sort()
    .filter((name) => expected.get(name) !== current.get(name));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.argv.includes('--write')) {
    rmSync(DIST, { recursive: true, force: true });
    mkdirSync(DIST, { recursive: true });
    for (const [name, text] of expectedDist()) {
      writeFileSync(join(DIST, name), text);
    }
  } else {
    const stale = staleDist();
    if (stale.length > 0) {
      console.error(`packages/mfe-vite/dist is stale (${stale.join(', ')}): run node scripts/mfe-vite-dist.ts --write`);
      process.exit(1);
    }
  }
}
