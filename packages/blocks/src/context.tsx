import type { JsonApiResource, PrincipalPermissions } from '@kn/sdk';
import {
  type ComponentPropsWithRef,
  type ComponentType,
  createContext,
  type MouseEvent,
  type ReactNode,
  useContext,
  useMemo,
} from 'react';

export type RouteParams = Readonly<Record<string, string>>;

/** How a block reaches other pages. The shell implements it over its router (spec p1/11 → Router). */
export interface BlocksNavigation {
  /** href of a route by name; path params filled by name, extra params ignored. */
  href(route: string, params?: RouteParams): string;
  /**
   * Goes to a route. `query` replaces the page's query string: a list writes its state there
   * (spec p2/28 → URL state) with `replace` on its own route (`current()`).
   */
  navigate(
    route: string,
    params?: RouteParams,
    options?: { readonly replace?: boolean; readonly query?: Readonly<Record<string, string>> | undefined },
  ): void;
  /**
   * The route of one record of any collection, for reference links. Without it (or when it
   * answers null) a reference shows its display value as plain text.
   */
  recordRoute?(collection: string, id: string): { readonly route: string; readonly params: RouteParams } | null;
  /** The page the shell is on, for `kn.favorite-toggle`. Without it the toggle renders nothing. */
  current?(): { readonly route: string; readonly params: RouteParams } | null;
  /** A query parameter of the page the shell is on (spec p2/30 R20). */
  query?(name: string): string | null;
}

export interface RecordActionProps {
  readonly collection: string;
  readonly record: JsonApiResource;
  close(): void;
}

/** A record action of the detail's "More actions" menu (spec p1/11, finding 19). */
export interface RecordAction {
  /** Registry key, e.g. `core.users.sign-in-link`. */
  readonly key: string;
  /** Message key of the menu item. */
  readonly labelKey: string;
  visible?(context: {
    readonly collection: string;
    readonly record: JsonApiResource;
    readonly permissions: PrincipalPermissions;
  }): boolean;
  /** Opened when the menu item is chosen. */
  readonly Dialog: ComponentType<RecordActionProps>;
}

export interface BlocksFallbacks {
  /** The access-denied page, in place (403 FORBIDDEN). */
  readonly Forbidden: ComponentType;
  readonly NotFound: ComponentType<{ readonly what: 'record' | 'collection' }>;
}

/**
 * The sibling routes of a record block, filled with the `collection` and `id` parameters. `new`
 * and `edit` are optional: a collection whose pages have no create or edit route (the seeded
 * `users` pages edit inline only) gets no New or Edit control.
 */
export interface RouteNames {
  readonly list: string;
  readonly detail: string;
  readonly new?: string | undefined;
  readonly edit?: string | undefined;
}

export interface BlocksContextValue {
  readonly navigation: BlocksNavigation;
  readonly permissions: PrincipalPermissions;
  readonly recordActions: Readonly<Record<string, RecordAction>>;
  readonly fallbacks: BlocksFallbacks;
  readonly settings: ClientSettings;
}

/** Effective `client` settings by key, as `GET /api/me/settings` serves them (spec p1/04). */
export type ClientSettings = Readonly<Record<string, unknown>>;

const BlocksContext = createContext<BlocksContextValue | null>(null);

export interface BlocksProviderProps {
  readonly navigation: BlocksNavigation;
  /** `GET /api/me/permissions` (`objectPermissions` may be `{}`). */
  readonly permissions: PrincipalPermissions;
  readonly recordActions?: Readonly<Record<string, RecordAction>>;
  readonly fallbacks: BlocksFallbacks;
  /**
   * `GET /api/me/settings` by key (the shell's boot load). The blocks read `ui.map.*` from it
   * (spec p2/05 → Map settings); without it no map shows.
   */
  readonly settings?: ClientSettings | undefined;
  readonly children: ReactNode;
}

const NO_ACTIONS: Readonly<Record<string, RecordAction>> = {};
const NO_SETTINGS: ClientSettings = {};

/** What every block needs from the shell. Render it inside `ApiProvider`, `QueryClientProvider` and `I18nProvider`. */
export function BlocksProvider({
  navigation,
  permissions,
  recordActions = NO_ACTIONS,
  fallbacks,
  settings = NO_SETTINGS,
  children,
}: BlocksProviderProps): ReactNode {
  const value = useMemo(
    () => ({ navigation, permissions, recordActions, fallbacks, settings }),
    [navigation, permissions, recordActions, fallbacks, settings],
  );
  return <BlocksContext.Provider value={value}>{children}</BlocksContext.Provider>;
}

export function useBlocks(): BlocksContextValue {
  const value = useContext(BlocksContext);
  if (value === null) {
    throw new Error('useBlocks: no BlocksProvider above this component');
  }
  return value;
}

export interface RouteLinkProps extends Omit<ComponentPropsWithRef<'a'>, 'href'> {
  readonly route: string;
  readonly params?: RouteParams | undefined;
  readonly testId?: string | undefined;
}

/**
 * A link to a route: a real `href` (open in a new tab works), and a plain click navigates
 * through the shell's router. Other props reach the `a` (a `Button asChild` passes its own).
 */
export function RouteLink({ route, params, testId, onClick, ...rest }: RouteLinkProps): ReactNode {
  const { navigation } = useBlocks();
  function handleClick(event: MouseEvent<HTMLAnchorElement>): void {
    onClick?.(event);
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    event.preventDefault();
    navigation.navigate(route, params);
  }
  return <a data-testid={testId} {...rest} href={navigation.href(route, params)} onClick={handleClick} />;
}
