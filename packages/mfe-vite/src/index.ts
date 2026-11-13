// @kn/mfe-vite (kn-dev spec p2/09a): the Vite plugins of first-party UI bundles. `knMfe` builds a
// bundle; `knShellHost` gives the shell its facades, import map, CSP hash include and bundle map.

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
export { caretRange, facadeName, installedVersion, packageOf, SHARED_SPECIFIERS, sri } from './shared.ts';
