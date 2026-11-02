import type { Story, StoryDefault } from '@ladle/react';
import { useState } from 'react';
import { RouteLink } from './context.tsx';
import { FakeBlocks, sampleServer } from './testing/harness.tsx';

/** Keyboard and ARIA notes: each component's descriptor `a11y` (Ladle's descriptor panel, spec p2/09 K6). */
export default {
  title: 'blocks/BlocksProvider',
  meta: { components: ['kn.blocks-provider', 'kn.route-link'] },
} satisfies StoryDefault;

/** A route link inside the blocks provider: the shell's navigation builds its href. */
export const Link: Story = () => {
  const [server] = useState(() => sampleServer());
  return (
    <FakeBlocks server={server}>
      <p className="p-4 text-fg">
        <RouteLink route="app.record" params={{ collection: 'tasks', id: 't1' }} className="text-primary underline">
          Open the task
        </RouteLink>
      </p>
    </FakeBlocks>
  );
};
