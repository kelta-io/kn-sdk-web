#!/usr/bin/env node
// Generated from src/pack-cli.ts by scripts/mfe-vite-node.ts. Do not edit: change the source, then run it with --write.
// `kn-module-pack <source> <out>` (kn-dev spec p4/08 C22): `packModule` from the command line.
// Exit 0 when written, 1 on a failure, 2 on usage.
import { packModule } from "./pack.js";
const [source, out, ...rest] = process.argv.slice(2);
if (source === undefined || out === undefined || rest.length > 0 || source.startsWith('-') || out.startsWith('-')) {
    console.error('usage: kn-module-pack <source directory> <output directory>');
    process.exit(2);
}
try {
    const packed = packModule(source, out);
    console.log(`wrote ${out}: kn-module.json, kn-package.json${packed.uiManifest === null ? '' : ', ui/'}`);
}
catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
}
