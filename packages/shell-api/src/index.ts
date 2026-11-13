// @kn/shell-api (kn-dev spec p4/08 C20): the root export is the module surface, what a module
// bundle may use of the shell. Its names are kn-protocol's `ui/module-surface.json` for
// `@kn/shell-api` exactly (`surface.test.ts`); a name added here is a surface change there first.
// The first-party members (the provider, the issuer, copy, storage, the chrome parts) are
// `@kn/shell-api/setup`, which no module may import.

import type { PrincipalPermissions } from '@kn/sdk';
import type { UseQueryResult } from '@tanstack/react-query';
import type { CollectionScope, CollectionSummary, Navigation, RouteRow, RouteTable, Workspace } from './api.ts';
import { useShellApi } from './api.ts';

export type { RecordAction, RecordActionProps } from '@kn/blocks';
export type {
  CollectionScope,
  CollectionSummary,
  Navigation,
  RouteParams,
  RouteRow,
  RouteTable,
  SetupCategory,
  Workspace,
} from './api.ts';
export {
  type ModuleAction,
  type ModuleBlock,
  type ModuleComponent,
  type ModuleComponentProps,
  registerComponent,
} from './register.ts';

export function useWorkspace(): Workspace {
  return useShellApi('useWorkspace').workspace;
}

/** The caller's permissions, as boot loaded them. */
export function usePermissions(): PrincipalPermissions {
  return useShellApi('usePermissions').permissions;
}

export function useRouteTable(): RouteTable {
  const api = useShellApi('useRouteTable');
  const current = api.useCurrentRoute();
  const { rows, setupCategories, get } = api.routes;
  return { rows, setupCategories, get, current };
}

export function useNavigation(): Navigation {
  return useShellApi('useNavigation').useNavigation();
}

export function useCollections(scope: CollectionScope): UseQueryResult<CollectionSummary[]> {
  return useShellApi('useCollections').useCollections(scope);
}

/** Any-of (spec p1/11 → Router → Permission): no list, or one permission of it held as `true`. */
export function mayOpen(row: Pick<RouteRow, 'permissions'>, held: Readonly<Record<string, boolean>>): boolean {
  return row.permissions.length === 0 || row.permissions.some((name) => held[name] === true);
}

export function byOrderThenName<T extends { readonly sortOrder: number; readonly name: string }>(a: T, b: T): number {
  return a.sortOrder - b.sortOrder || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
}
