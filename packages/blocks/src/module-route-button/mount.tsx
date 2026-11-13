/** The providers around the button in `module-route-button.test.ts` (test only). */
import type { ApiClient } from '@kn/sdk';
import { I18nProvider, type Messages } from '@kn/ui';
import type { ReactNode } from 'react';
import type { FakeServer } from '../testing/fakeServer.ts';
import { FakeBlocks } from '../testing/harness.tsx';
import { ModuleRouteButton, type ModuleRouteButtonProps } from './ModuleRouteButton.tsx';
import type { ModuleRouteRef } from './redirect.ts';

export interface MountedProps {
  readonly server: FakeServer;
  readonly client: ApiClient;
  readonly messages: Messages;
  readonly routes: readonly ModuleRouteRef[];
  readonly openUrl: (url: string) => void;
  readonly props: ModuleRouteButtonProps;
}

export function Mounted({ server, client, messages, routes, openUrl, props }: MountedProps): ReactNode {
  return (
    <I18nProvider messages={messages}>
      <FakeBlocks
        server={{ ...server, client }}
        navigation={{ href: () => '#', navigate: () => {}, openUrl }}
        moduleRoutes={routes}
      >
        <ModuleRouteButton {...props} />
      </FakeBlocks>
    </I18nProvider>
  );
}
