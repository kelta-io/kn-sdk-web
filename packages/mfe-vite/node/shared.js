// Generated from src/shared.ts by scripts/mfe-vite-node.ts. Do not edit: change the source, then run it with --write.
// The shell's shared list (spec p2/09a → Shared singletons and the import map): the specifiers a
// bundle takes from the shell, never bundling its own copy. kn-shell's build reads it from here
// (spec p4/08 C19: it moved with `@kn/mfe-vite`); `@kn/blocks/view-runtime` is the view runtime
// (slice 29), and `@kn/shell-api/setup` the first-party members of the shell API (spec p4/08 C20).
// Neither is on the module surface (`module-surface.json`). Formula transport stays lazy.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
export const SHARED_SPECIFIERS = [
    'react',
    'react/jsx-runtime',
    'react-dom',
    'react-dom/client',
    'react-router',
    '@tanstack/react-query',
    'react-hook-form',
    'zod',
    '@kn/ui',
    '@kn/blocks',
    '@kn/blocks/view-runtime',
    '@kn/formula',
    '@kn/sdk',
    '@kn/sdk/react',
    '@kn/shell-api',
    '@kn/shell-api/setup',
];
/** The package of a specifier: `react/jsx-runtime` → `react`, `@kn/ui` → `@kn/ui`. */
export function packageOf(specifier) {
    const parts = specifier.split('/');
    return specifier.startsWith('@') ? parts.slice(0, 2).join('/') : (parts[0] ?? specifier);
}
/** The installed version of `pkg`, read from `node_modules/<pkg>/package.json` above `root`. */
export function installedVersion(pkg, root) {
    for (let dir = root;; dir = dirname(dir)) {
        const file = join(dir, 'node_modules', pkg, 'package.json');
        if (existsSync(file)) {
            const version = JSON.parse(readFileSync(file, 'utf8')).version;
            if (typeof version !== 'string') {
                throw new Error(`${file} has no version`);
            }
            return version;
        }
        if (dirname(dir) === dir) {
            throw new Error(`${pkg} is not installed above ${root}`);
        }
    }
}
/** The caret range a bundle built against `version` needs: `^major.minor`. */
export function caretRange(version) {
    const match = /^([0-9]+)\.([0-9]+)\./.exec(version);
    if (match === null) {
        throw new Error(`not a version: ${version}`);
    }
    return `^${match[1]}.${match[2]}`;
}
/** SHA-256 in SRI form. */
export function sri(content) {
    return `sha256-${createHash('sha256').update(content).digest('base64')}`;
}
/** The facade entry name of a specifier: `react/jsx-runtime` → `shared-react-jsx-runtime`. */
export function facadeName(specifier) {
    return `shared-${specifier.replace(/^@/, '').replace(/[^a-z0-9]+/gi, '-')}`;
}
