import type { Story, StoryDefault } from '@ladle/react';
import { ModuleRouteButton } from './module-route-button/ModuleRouteButton.tsx';
import { FakeBlocks, sampleServer } from './testing/harness.tsx';

/** Keyboard and ARIA notes: each component's descriptor `a11y` (Ladle's descriptor panel, spec p2/09 K6). */
export default {
  title: 'blocks/ModuleRouteButton',
  meta: { components: ['kn.module-route-button'] },
} satisfies StoryDefault;

const ROUTES = [
  {
    module: 'sample-module',
    key: 'checkout-sessions',
    path: '/checkout-sessions',
    methods: ['POST'],
    answer: { kind: 'redirect', hosts: ['pay.example.com'] },
  },
];

export const Default: Story = () => (
  <FakeBlocks server={sampleServer()} moduleRoutes={ROUTES}>
    <div className="p-4">
      <ModuleRouteButton
        module="sample-module"
        route="checkout-sessions"
        label="Subscribe"
        type="checkout-sessions"
        body={{ plan: 'basic' }}
      />
    </div>
  </FakeBlocks>
);
