/** `renderBlock`: a block under every provider it needs, over a fake server, for Vitest. */
import type { PrincipalPermissions } from '@kn/sdk';
import { I18nProvider, type Messages, Toaster, uiMessages } from '@kn/ui';
import { type RenderResult, render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { type Mock, vi } from 'vitest';
import type { BlocksNavigation, BlocksRealtime, ClientSettings, RecordAction } from '../context.tsx';
import { blocksMessages } from '../messages.ts';
import type { ModuleRouteRef } from '../module-route-button/redirect.ts';
import { RecordPageProvider } from '../record-page.tsx';
import type { FakeServer } from './fakeServer.ts';
import { FakeBlocks, sampleServer } from './harness.tsx';

export const MESSAGES = { ...uiMessages, ...blocksMessages };

export interface RenderedBlock extends RenderResult {
  readonly server: FakeServer;
  readonly navigate: Mock<BlocksNavigation['navigate']>;
}

export function renderBlock(
  ui: ReactNode,
  options: {
    readonly server?: FakeServer;
    readonly permissions?: PrincipalPermissions;
    readonly recordActions?: Readonly<Record<string, RecordAction>>;
    readonly recordRoute?: BlocksNavigation['recordRoute'];
    readonly settings?: ClientSettings;
    /** The signed-in user's id; default none. */
    readonly userId?: string | null;
    readonly realtime?: BlocksRealtime;
    /** The UI manifest's module routes for this user; default none. */
    readonly moduleRoutes?: readonly ModuleRouteRef[];
    /** More messages over the blocks' own (data copy a host loads). */
    readonly messages?: Messages;
    /** The page's query parameters. */
    readonly query?: Readonly<Record<string, string>>;
    /** The host route's open tab. */
    readonly tab?: string;
    /** The page the shell is on: a list writes its URL state with `navigate` on it. */
    readonly current?: { readonly route: string; readonly params: Readonly<Record<string, string>> };
  } = {},
): RenderedBlock {
  const server = options.server ?? sampleServer();
  const navigate = vi.fn<BlocksNavigation['navigate']>();
  const navigation: BlocksNavigation = {
    href: (route, params) => `/${route}/${Object.values(params ?? {}).join('/')}`,
    navigate,
    ...(options.recordRoute === undefined ? {} : { recordRoute: options.recordRoute }),
    query: (name) => options.query?.[name] ?? null,
    ...(options.current === undefined ? {} : { current: () => options.current ?? null }),
  };
  const result = render(
    <I18nProvider messages={options.messages === undefined ? MESSAGES : { ...MESSAGES, ...options.messages }}>
      <FakeBlocks
        server={server}
        navigation={navigation}
        permissions={options.permissions}
        recordActions={options.recordActions}
        settings={options.settings}
        userId={options.userId}
        realtime={options.realtime}
        moduleRoutes={options.moduleRoutes}
      >
        {options.tab === undefined ? ui : <RecordPageProvider tab={options.tab}>{ui}</RecordPageProvider>}
      </FakeBlocks>
      <Toaster />
    </I18nProvider>,
  );
  return { ...result, server, navigate };
}
