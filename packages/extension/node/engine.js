// Generated from src/engine.ts by scripts/extension-node.ts. Do not edit: change the source, then run it with --write.
var __rewriteRelativeImportExtension = (this && this.__rewriteRelativeImportExtension) || function (path, preserveJsx) {
    if (typeof path === "string" && /^\.\.?\//.test(path)) {
        return path.replace(/\.(tsx)$|((?:\.d)?)((?:\.[^./]+?)?)\.([cm]?)ts$/i, function (m, tsx, d, ext, cm) {
            return tsx ? preserveJsx ? ".jsx" : ".js" : d && (!ext || !cm) ? m : (d + ext + "." + cm.toLowerCase() + "js");
        });
    }
    return path;
};
// The platform's JavaScript engine under Node (kn-dev spec p4/11 → Guest SDKs): the vendored
// `engine/kn-js-engine.wasm`, a component of the world `kn:extension/js-engine@1.0.0`, transpiled
// with jco. A development aid, not the sandbox: jco runs the engine on Node's WebAssembly, with no
// fuel, no memory cap, no frozen clock and no NaN canonicalization.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
/** The pinned engine: `engine/SOURCE.md` names the same release and digest. */
export const ENGINE = {
    source: 'kelta-io/kn-sdk-rust',
    tag: 'v0.34.0',
    world: 'kn:extension/js-engine@1.0.0',
    sha256: 'ea8a2578f26a714da72ae9e158790db539e729096cece397087665b583840235',
};
const ENGINE_FILE = new URL('../engine/kn-js-engine.wasm', import.meta.url);
/** The engine's bytes. Throws unless their `sha256` is the pinned one. */
export function engineBytes(file = ENGINE_FILE) {
    const bytes = readFileSync(file);
    const found = createHash('sha256').update(bytes).digest('hex');
    if (found !== ENGINE.sha256) {
        throw new Error(`engine/kn-js-engine.wasm has sha256 ${found}, not the pinned ${ENGINE.sha256} (${ENGINE.source} ${ENGINE.tag}): reinstall @kn/extension`);
    }
    return bytes;
}
/**
 * The WASI imports. The engine links them and reads none for a bundle, apart from the wall clock
 * and randomness; like the platform, the SDK gives it no environment and no directory.
 */
async function wasi() {
    const { cli, clocks, filesystem, io, random } = await import('@bytecodealliance/preview2-shim');
    return {
        'wasi:cli/environment': { getEnvironment: () => [], getArguments: () => [], initialCwd: () => undefined },
        'wasi:cli/exit': cli.exit,
        'wasi:cli/stderr': cli.stderr,
        'wasi:cli/stdin': cli.stdin,
        'wasi:cli/stdout': cli.stdout,
        'wasi:cli/terminal-input': cli.terminalInput,
        'wasi:cli/terminal-output': cli.terminalOutput,
        'wasi:cli/terminal-stderr': cli.terminalStderr,
        'wasi:cli/terminal-stdin': cli.terminalStdin,
        'wasi:cli/terminal-stdout': cli.terminalStdout,
        'wasi:clocks/monotonic-clock': clocks.monotonicClock,
        'wasi:clocks/wall-clock': clocks.wallClock,
        'wasi:filesystem/preopens': { getDirectories: () => [] },
        'wasi:filesystem/types': filesystem.types,
        'wasi:io/error': io.error,
        'wasi:io/streams': io.streams,
        'wasi:random/random': random.random,
    };
}
async function load() {
    // Imported here, not at the top: jco is itself a wasm component, and a command line with a
    // usage error should not pay for loading it.
    const { transpileBytes } = await import('@bytecodealliance/jco-transpile');
    const imports = await wasi();
    const { files } = await transpileBytes(engineBytes(), {
        name: 'engine',
        instantiation: { tag: 'async' },
        emitTypescriptDeclarations: false,
        namespacedExports: false,
    });
    const file = (name) => {
        const found = files[name];
        if (found === undefined) {
            throw new Error(`jco gave no ${name} for the engine`);
        }
        return found;
    };
    // jco's output is one module with no import: it loads from memory, and nothing is written to disk.
    const script = `data:text/javascript;base64,${Buffer.from(file('engine.js')).toString('base64')}`;
    const transpiled = (await import(__rewriteRelativeImportExtension(/* @vite-ignore */ script, true)));
    const modules = new Map();
    for (const name of Object.keys(files)) {
        if (name.endsWith('.wasm')) {
            modules.set(name, await WebAssembly.compile(file(name)));
        }
    }
    const coreModule = (name) => {
        const found = modules.get(name);
        if (found === undefined) {
            throw new Error(`the engine has no core module ${name}`);
        }
        return found;
    };
    return {
        async instantiate(host) {
            const root = await transpiled.instantiate(coreModule, {
                ...imports,
                'kn:extension/log': { write: host.log },
                'kn:extension/records': { get: host.get, find: host.find },
            });
            return root.javascript;
        },
    };
}
let loaded;
/** The pinned engine, transpiled once per process. Rejects when the vendored file is not the pinned one. */
export function loadEngine() {
    loaded ??= load();
    return loaded;
}
