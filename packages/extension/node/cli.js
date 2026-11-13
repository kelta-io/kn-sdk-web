#!/usr/bin/env node
// Generated from src/cli.ts by scripts/extension-node.ts. Do not edit: change the source, then run it with --write.
// `kn-extension` (kn-dev spec p4/11 → Guest SDKs):
//
//   kn-extension bundle <entry> --out <file.js>
//   kn-extension test <bundle.js> [--write <json file>] [--records <json file>] [--entry <name>]
//
// Exit 0 when done, 1 on a failure (no bundle, or a call that gave no answer), 2 on usage.
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { BundleFailure, bundle, checkBundle } from "./bundle.js";
import { ENGINE } from "./engine.js";
import { completeWrite, ENTRIES, runBundle } from "./run.js";
const USAGE = `usage:
  kn-extension bundle <entry> --out <file.js>
      Bundles <entry> (JavaScript or TypeScript) and what it imports into one ES module with no
      import, checks it on the pinned engine, writes it and prints its sha256.
  kn-extension test <bundle.js> [--write <json file>] [--records <json file>] [--entry <name>]
      Runs a bundle on the pinned engine (${ENGINE.source} ${ENGINE.tag}) and prints each
      answer as JSON. --write holds the write (what is absent gets a default); --records holds
      the records the stub host serves, {"<collection>": [{"id": …, …}]}; --entry is one of
      ${ENTRIES.join(', ')} (default: beforeDelete for a delete, else beforeSave and
      validate, each if the bundle exports it).
      A development aid, not the sandbox: no fuel, no memory cap, no frozen clock.`;
class Usage extends Error {
}
const json = (path) => {
    try {
        return JSON.parse(readFileSync(path, 'utf8'));
    }
    catch (error) {
        throw new BundleFailure(`${path}: ${error instanceof Error ? error.message : String(error)}`);
    }
};
async function bundleCommand(argv) {
    const { values, positionals } = parseArgs({
        args: argv,
        allowPositionals: true,
        options: { out: { type: 'string' } },
    });
    const [entry, ...rest] = positionals;
    if (entry === undefined || rest.length > 0 || values.out === undefined) {
        throw new Usage();
    }
    const built = await bundle(entry);
    writeFileSync(values.out, built.code);
    console.log(`${values.out}: ${Buffer.byteLength(built.code)} bytes, exports ${built.exports.join(', ')}`);
    console.log(`sha256: ${built.sha256}`);
    return 0;
}
async function testCommand(argv) {
    const { values, positionals } = parseArgs({
        args: argv,
        allowPositionals: true,
        options: { write: { type: 'string' }, records: { type: 'string' }, entry: { type: 'string' } },
    });
    const [file, ...rest] = positionals;
    const named = values.entry;
    if (file === undefined ||
        rest.length > 0 ||
        (named !== undefined && !ENTRIES.includes(named))) {
        throw new Usage();
    }
    const source = readFileSync(file, 'utf8');
    const checked = await checkBundle(source, file);
    const write = completeWrite(values.write === undefined ? {} : json(values.write));
    const records = values.records === undefined ? {} : json(values.records);
    const forWrite = write.operation === 'delete' ? ['beforeDelete'] : ['beforeSave', 'validate'];
    const entries = named === undefined ? forWrite.filter((entry) => checked.exports.includes(entry)) : [named];
    const calls = {};
    let failed = false;
    for (const entry of entries) {
        const result = await runBundle(source, { entry, write, records });
        failed ||= !result.ok;
        calls[entry] = result;
    }
    console.log(JSON.stringify({ sha256: checked.sha256, exports: checked.exports, write, calls }, null, 2));
    return failed ? 1 : 0;
}
async function main(argv) {
    const [command, ...rest] = argv;
    try {
        if (command === 'bundle') {
            return await bundleCommand(rest);
        }
        if (command === 'test') {
            return await testCommand(rest);
        }
        throw new Usage();
    }
    catch (error) {
        // `parseArgs` throws a `TypeError` with a code for an unknown or malformed option.
        if (error instanceof Usage || (error instanceof TypeError && 'code' in error)) {
            console.error(USAGE);
            return 2;
        }
        console.error(error instanceof Error ? error.message : String(error));
        return 1;
    }
}
process.exitCode = await main(process.argv.slice(2));
