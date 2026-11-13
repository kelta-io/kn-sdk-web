// Generated from src/index.ts by scripts/mfe-vite-node.ts. Do not edit: change the source, then run it with --write.
// @kn/mfe-vite (kn-dev spec p2/09a, p4/08): the Vite plugins of UI bundles. `knMfe` builds a
// first-party bundle; `knShellHost` gives the shell its facades, import map, CSP hash include and
// bundle map; `knModule` builds a module's UI and its components records; `packModule` makes a
// publishable module directory.
export { BUNDLE_MAP_ID, importMapScript, knShellHost } from "./host.js";
export { entryName, knMfe, sharedImports, } from "./mfe.js";
export { canonicalPretty, checkDescriptors, componentsRecords, exposeKind, knModule, ModuleCheckError, readDescriptors, registrations, } from "./module.js";
export { jcs, packageDocument, packedModule, packModule, sha256 } from "./pack.js";
export { caretRange, facadeName, installedVersion, packageOf, SHARED_SPECIFIERS, sri } from "./shared.js";
