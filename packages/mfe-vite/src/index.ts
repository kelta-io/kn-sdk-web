// @kn/mfe-vite (kn-dev spec p2/09a, p4/08): the Vite plugins of UI bundles. `knMfe` builds a
// first-party bundle; `knShellHost` gives the shell its facades, import map, CSP hash include and
// bundle map; `knModule` builds a module's UI and its components records; `packModule` makes a
// publishable module directory.

export { BUNDLE_MAP_ID, type HostBundle, type HostOptions, importMapScript, knShellHost } from './host.ts';
export {
  type BundleManifest,
  type ExposeKind,
  type ExposeSpec,
  entryName,
  knMfe,
  type MfeOptions,
  sharedImports,
} from './mfe.ts';
export {
  canonicalPretty,
  checkDescriptors,
  componentsRecords,
  exposeKind,
  knModule,
  type ModuleBundleManifest,
  ModuleCheckError,
  type ModuleExposeKind,
  type ModuleOptions,
  type Registration,
  readDescriptors,
  registrations,
} from './module.ts';
export { jcs, type PackedModule, packageDocument, packedModule, packModule, sha256 } from './pack.ts';
export { caretRange, facadeName, installedVersion, packageOf, SHARED_SPECIFIERS, sri } from './shared.ts';
