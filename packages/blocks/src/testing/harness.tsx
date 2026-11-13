/** Providers around a block in the stories and tests: React Query, the fake API, `BlocksProvider`. */
import type { PrincipalPermissions } from '@kn/sdk';
import { ApiProvider } from '@kn/sdk/react';
import { EmptyState, useT } from '@kn/ui';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import {
  type BlocksFallbacks,
  type BlocksNavigation,
  BlocksProvider,
  type BlocksRealtime,
  type ClientSettings,
  type RecordAction,
} from '../context.tsx';
import type { ModuleRouteRef } from '../module-route-button/redirect.ts';
import { createFakeServer, type FakeServer, type FakeServerOptions } from './fakeServer.ts';
import {
  ALL_ALLOWED,
  DEAL_RECORDS,
  DEALS,
  FIELD_TYPES,
  PEOPLE,
  PEOPLE_RECORDS,
  READINGS,
  TASK_RECORDS,
  TASKS,
  VENUE_RECORDS,
  VENUES,
} from './fixtures.ts';

export const ROUTES = { list: 'app.records', detail: 'app.record', new: 'app.record-new', edit: 'app.record-edit' };

/** A navigation that only builds hrefs: stories stay on their page. */
export const STAY: BlocksNavigation = {
  href: (route, params) => `#${route}${params === undefined ? '' : `?${new URLSearchParams(params).toString()}`}`,
  navigate: () => {},
};

function Forbidden(): ReactNode {
  const t = useT();
  return <EmptyState testId="fallback-forbidden" icon="lock" title={t('blocks.error.title')} />;
}

function NotFound({ what }: { readonly what: 'record' | 'collection' }): ReactNode {
  return <EmptyState testId={`fallback-not-found-${what}`} icon="search" title={what} />;
}

export const FALLBACKS: BlocksFallbacks = { Forbidden, NotFound };

/** The sample workspace: tasks, people, readings. */
export function sampleServer(overrides: Partial<FakeServerOptions> = {}): FakeServer {
  return createFakeServer({
    collections: [
      { schema: TASKS, records: TASK_RECORDS },
      { schema: PEOPLE, records: PEOPLE_RECORDS },
      { schema: READINGS, records: [] },
      { schema: VENUES, records: VENUE_RECORDS },
    ],
    fieldTypes: FIELD_TYPES,
    ...overrides,
  });
}

/** The list modes' workspace (spec p2/28): deals and people. */
export function dealsServer(overrides: Partial<FakeServerOptions> = {}): FakeServer {
  return createFakeServer({
    collections: [
      { schema: DEALS, records: DEAL_RECORDS },
      { schema: PEOPLE, records: PEOPLE_RECORDS },
    ],
    fieldTypes: FIELD_TYPES,
    ...overrides,
  });
}

export interface FakeBlocksProps {
  readonly server: FakeServer;
  readonly navigation?: BlocksNavigation | undefined;
  readonly permissions?: PrincipalPermissions | undefined;
  readonly recordActions?: Readonly<Record<string, RecordAction>> | undefined;
  readonly settings?: ClientSettings | undefined;
  readonly userId?: string | null | undefined;
  readonly realtime?: BlocksRealtime | null | undefined;
  readonly moduleRoutes?: readonly ModuleRouteRef[] | undefined;
  readonly children: ReactNode;
}

export function FakeBlocks({
  server,
  navigation = STAY,
  permissions = ALL_ALLOWED,
  recordActions,
  settings,
  userId = null,
  realtime = null,
  moduleRoutes,
  children,
}: FakeBlocksProps): ReactNode {
  const [queries] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } }),
  );
  return (
    <QueryClientProvider client={queries}>
      <ApiProvider client={server.client}>
        <BlocksProvider
          navigation={navigation}
          permissions={permissions}
          fallbacks={FALLBACKS}
          settings={settings}
          userId={userId}
          realtime={realtime}
          moduleRoutes={moduleRoutes}
          {...(recordActions === undefined ? {} : { recordActions })}
        >
          {children}
        </BlocksProvider>
      </ApiProvider>
    </QueryClientProvider>
  );
}
