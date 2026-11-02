import type { Story, StoryDefault } from '@ladle/react';
import { useState } from 'react';
import { RecordForm } from './RecordForm.tsx';
import { errorResponse } from './testing/fakeServer.ts';
import { id } from './testing/fixtures.ts';
import { FakeBlocks, ROUTES, sampleServer } from './testing/harness.tsx';

/** Keyboard and ARIA notes: each component's descriptor `a11y` (Ladle's descriptor panel, spec p2/09 K6). */
export default {
  title: 'blocks/RecordForm',
  meta: { components: ['kn.record-form'] },
} satisfies StoryDefault;

export const Default: Story = () => {
  const [server] = useState(() => sampleServer());
  return (
    <FakeBlocks server={server}>
      <RecordForm collection="tasks" routes={ROUTES} />
    </FakeBlocks>
  );
};

export const Edit: Story = () => {
  const [server] = useState(() => sampleServer());
  return (
    <FakeBlocks server={server}>
      <RecordForm collection="tasks" id={id(1)} routes={ROUTES} />
    </FakeBlocks>
  );
};

export const Loading: Story = () => {
  const [server] = useState(() => sampleServer({ hang: true }));
  return (
    <FakeBlocks server={server}>
      <RecordForm collection="tasks" id={id(1)} routes={ROUTES} />
    </FakeBlocks>
  );
};

export const LoadError: Story = () => {
  const [server] = useState(() =>
    sampleServer({
      intercept: (request) =>
        request.path === '/api/collection-definitions/tasks'
          ? errorResponse(503, 'DATABASE_BUSY', 'The database is busy', {}, 'req-story')
          : undefined,
    }),
  );
  return (
    <FakeBlocks server={server}>
      <RecordForm collection="tasks" routes={ROUTES} />
    </FakeBlocks>
  );
};
