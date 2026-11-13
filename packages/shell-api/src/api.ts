// The value the shell provides and the one context every `@kn/shell-api` hook reads. Internal: the
// root (`index.ts`, the module surface) and `setup.tsx` (first-party members) both read it, so the
// shell, its first-party bundles and module bundles share this one context object through the
// import map (kn-dev spec p2/09a → Shared singletons, spec p4/08 C20).
//
// No token, refresh or session object is reachable from here: a bundle calls the API through
// `@kn/sdk`'s `useApi()` and the issuer only through `useIssuer()`'s explicit commands.
import type { AdmittedView, ViewRegistry } from '@kn/blocks/view-runtime';
import type { PrincipalPermissions, UiMenuItems } from '@kn/sdk';
import type { Messages } from '@kn/ui';
import type { UseQueryResult } from '@tanstack/react-query';
import { type ComponentType, createContext, type ReactNode, useContext } from 'react';

export interface Workspace {
  readonly slug: string;
  readonly name: string;
}

/** One route row of the caller's table (spec p1/11 → `ui-routes`). */
export interface RouteRow {
  readonly id: string;
  readonly name: string;
  readonly path: string;
  readonly area: string | null;
  readonly chrome: string | null;
  readonly target: unknown;
  readonly title: string | null;
  readonly description: string | null;
  readonly icon: string | null;
  readonly permissions: readonly string[];
  readonly setupCategory: string | null;
  readonly enabled: boolean;
  readonly sortOrder: number;
}

export interface SetupCategory {
  readonly id: string;
  readonly name: string;
  readonly displayName: string;
  readonly description: string | null;
  readonly icon: string | null;
  readonly group: string;
  readonly sortOrder: number;
}

export type RouteParams = Readonly<Record<string, string | undefined>>;

export interface RouteTable {
  /** The caller's rows, by `sortOrder`, then `name`. */
  readonly rows: readonly RouteRow[];
  /** The setup categories the caller's rows name. */
  readonly setupCategories: readonly SetupCategory[];
  get(name: string): RouteRow | undefined;
  /** The current route's row, or undefined. */
  readonly current: RouteRow | undefined;
}

/** Navigation by route name: pages never spell a path (spec p1/11 → Router → Links). */
export interface Navigation {
  navigate(route: string, params?: RouteParams, options?: { readonly replace?: boolean }): void;
  href(route: string, params?: RouteParams): string;
  has(route: string): boolean;
}

/** A collection as the shell's collection lists read it. */
export interface CollectionSummary {
  readonly id: string;
  readonly name: string;
  readonly displayName: string;
  readonly description: string | null;
  readonly active: boolean;
  readonly systemCollection: boolean;
}

/** `app`: active, non-system, by display name; `all`: every collection, by name. */
export type CollectionScope = 'app' | 'all';

/** The chrome regions a shared menu can drive (spec p2/22 → Regions). */
export type MenuRegion = 'app' | 'setup' | 'user';

/** Where a chrome is: an item's `areas` narrows it to these. */
export type MenuArea = 'app' | 'setup';

/** One filtered tree of a region, with the layout it renders in. */
export interface MenuItemsProps {
  readonly items: UiMenuItems;
  readonly area: MenuArea;
  readonly layout: 'bar' | 'sidebar';
}

/** An issuer answer: the status, the parsed JSON body (or undefined) and the request id. */
export interface IssuerAnswer {
  readonly status: number;
  readonly body: unknown;
  readonly requestId: string | null;
}

/** Explicit issuer commands exposed to setup; never a token, session or raw transport. */
export interface Issuer {
  /** `POST {issuerBase}/{slug}/claim-links` for the user (spec p1/11 finding 19). */
  mintClaimLink(userId: string): Promise<IssuerAnswer>;
  /** Queue an invitation; P2/17 returns an opaque pending receipt, never a URL. */
  inviteUser(userId: string): Promise<IssuerAnswer>;
  /** Explicit confirmed session-ending password reset. */
  resetUserPassword(userId: string): Promise<IssuerAnswer>;
}

export interface ChromeSlotsProps {
  readonly slot: 'shell.header' | 'shell.overlay';
  readonly area: 'app' | 'setup';
}

/** The chrome parts a bundle's chrome reuses, so it looks like the shell's. */
/**
 * A view's module keys resolved by the shell (kn-dev spec p4/08 C10): `children` gets the registry
 * to hand its `ViewRuntime`, and the module record actions the view's props name join the blocks
 * provider. `base` is the registry the view starts from (default: the compiled table).
 */
export interface ViewBlocksProps {
  readonly view: AdmittedView;
  readonly base?: ViewRegistry | undefined;
  readonly children: (registry: ViewRegistry) => ReactNode;
}

export interface ChromeParts {
  readonly Brand: ComponentType;
  readonly Main: ComponentType;
  readonly SkipLinks: ComponentType<{ readonly navigation: boolean }>;
  readonly UserMenu: ComponentType<{ readonly area: 'app' | 'setup' }>;
  readonly MenuItems: ComponentType<MenuItemsProps>;
  readonly CommandPalette: ComponentType<{ readonly items: UiMenuItems }>;
  readonly ChromeSlots: ComponentType<ChromeSlotsProps>;
  /**
   * The setup host (kn-dev spec p2/41 → The setup chrome): reads the copy catalog and the chrome
   * view `core.chrome.setup`, mounts it around the router's page, falls back to a compiled frame.
   */
  readonly SetupHost: ComponentType;
  /** The router's page in the `main` landmark, then `shell.overlay` rows: the `kn.outlet` block. */
  readonly SetupOutlet: ComponentType;
  /** The shell's module loader for a view a first-party bundle mounts (the view builder's preview). */
  readonly ViewBlocks: ComponentType<ViewBlocksProps>;
}

/** The value the shell provides. Hook members are called as hooks (the same order every render). */
export interface ShellApi {
  readonly workspace: Workspace;
  readonly permissions: PrincipalPermissions;
  readonly routes: Omit<RouteTable, 'current'>;
  readonly useCurrentRoute: () => RouteRow | undefined;
  /** A region's items for the area, or its last resort. Never empty for `user`. */
  readonly useRegionItems: (region: MenuRegion, area: MenuArea) => UiMenuItems;
  readonly useNavigation: () => Navigation;
  readonly useCollections: (scope: CollectionScope) => UseQueryResult<CollectionSummary[]>;
  readonly issuer: Issuer;
  /** Adds messages to the shell's catalog; a key already there keeps its message. */
  readonly addMessages: (messages: Messages) => void;
  /** The browser's `localStorage` (a fake in tests). */
  readonly localStorage: Storage;
  readonly parts: ChromeParts;
}

export const ShellApiContext = createContext<ShellApi | null>(null);

export function useShellApi(hook: string): ShellApi {
  const value = useContext(ShellApiContext);
  if (value === null) {
    throw new Error(`${hook}: no ShellApiProvider above this component`);
  }
  return value;
}
