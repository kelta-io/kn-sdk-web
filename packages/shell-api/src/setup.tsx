// @kn/shell-api/setup (kn-dev spec p4/08 C20): the first-party members of the shell API, for the
// shell and its first-party bundles (the setup bundle). It is on the first-party shared list
// (`@kn/mfe-vite`'s `SHARED_SPECIFIERS`) and never on the module surface, so these members are
// free to change with the shell. A module's copy is its `ui-messages` rows, read with `useT`.
import type { UiMenuItems } from '@kn/sdk';
import type { Messages } from '@kn/ui';
import type { ReactNode } from 'react';
import {
  type ChromeSlotsProps,
  type Issuer,
  type MenuArea,
  type MenuItemsProps,
  type MenuRegion,
  type ShellApi,
  ShellApiContext,
  useShellApi,
  type ViewBlocksProps,
} from './api.ts';

export type {
  ChromeParts,
  ChromeSlotsProps,
  Issuer,
  IssuerAnswer,
  MenuArea,
  MenuItemsProps,
  MenuRegion,
  ShellApi,
  ViewBlocksProps,
} from './api.ts';

/** A page component's props: the route row's `params`, bindings resolved. */
export type PageProps = Readonly<Record<string, unknown>>;

/** A chrome's props: none; it renders the page through `Main`. */
export type ChromeProps = Readonly<Record<string, never>>;

export function ShellApiProvider({
  value,
  children,
}: {
  readonly value: ShellApi;
  readonly children: ReactNode;
}): ReactNode {
  return <ShellApiContext.Provider value={value}>{children}</ShellApiContext.Provider>;
}

export function useIssuer(): Issuer {
  return useShellApi('useIssuer').issuer;
}

/**
 * Adds a bundle's messages to the shell's catalog (add-only: a key already there keeps its
 * message; call it at the top of a page).
 */
export function useMessages(messages: Messages): void {
  useShellApi('useMessages').addMessages(messages);
}

export function useLocalStorage(): Storage {
  return useShellApi('useLocalStorage').localStorage;
}

export function useRegionItems(region: MenuRegion, area: MenuArea): UiMenuItems {
  return useShellApi('useRegionItems').useRegionItems(region, area);
}

/** The product mark and the workspace name. */
export function Brand(): ReactNode {
  const { Brand: Part } = useShellApi('Brand').parts;
  return <Part />;
}

/** The page's `main` landmark, rendering the route's page. */
export function Main(): ReactNode {
  const { Main: Part } = useShellApi('Main').parts;
  return <Part />;
}

export function SkipLinks({ navigation }: { readonly navigation: boolean }): ReactNode {
  const { SkipLinks: Part } = useShellApi('SkipLinks').parts;
  return <Part navigation={navigation} />;
}

export function UserMenu({ area }: { readonly area: 'app' | 'setup' }): ReactNode {
  const { UserMenu: Part } = useShellApi('UserMenu').parts;
  return <Part area={area} />;
}

/** The one renderer of a menu's items (spec p2/22 → One renderer). */
export function MenuItems(props: MenuItemsProps): ReactNode {
  const { MenuItems: Part } = useShellApi('MenuItems').parts;
  return <Part {...props} />;
}

/** The search button and the palette (spec p2/22 → Command palette). */
export function CommandPalette({ items }: { readonly items: UiMenuItems }): ReactNode {
  const { CommandPalette: Part } = useShellApi('CommandPalette').parts;
  return <Part items={items} />;
}

/** A chrome's slot assignments of its area (kn-dev spec p2/34 R22). */
export function ChromeSlots(props: ChromeSlotsProps): ReactNode {
  const { ChromeSlots: Part } = useShellApi('ChromeSlots').parts;
  return <Part {...props} />;
}

/** A setup chrome's host: the chrome view around the page, or the fallback frame. */
export function SetupHost(): ReactNode {
  const { SetupHost: Part } = useShellApi('SetupHost').parts;
  return <Part />;
}

/** The setup chrome's outlet: where the router's page renders. */
export function SetupOutlet(): ReactNode {
  const { SetupOutlet: Part } = useShellApi('SetupOutlet').parts;
  return <Part />;
}

/**
 * A view a first-party bundle mounts with its module keys resolved by the shell (kn-dev spec p4/08
 * C10): `children` gets the registry for its `ViewRuntime`.
 */
export function ViewBlocks(props: ViewBlocksProps): ReactNode {
  const { ViewBlocks: Part } = useShellApi('ViewBlocks').parts;
  return <Part {...props} />;
}
