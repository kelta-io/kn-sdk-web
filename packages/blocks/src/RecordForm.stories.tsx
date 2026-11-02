import type { Story, StoryDefault } from '@ladle/react';
import { useState } from 'react';
import { RecordForm } from './RecordForm.tsx';
import { errorResponse } from './testing/fakeServer.ts';
import { id } from './testing/fixtures.ts';
import { FakeBlocks, ROUTES, sampleServer } from './testing/harness.tsx';

/**
 * Keyboard: Tab moves through the controls in field order, then Save and Cancel; Enter in a
 * single-line input submits. A reference is a combobox (type to search, arrows, Enter, Escape).
 * ARIA: every control has a visible label; its description and error are tied by
 * `aria-describedby`, and `aria-invalid` marks an error; the error summary is `role="alert"`
 * with links to the fields.
 */
export default {
  title: 'blocks/RecordForm',
  meta: { a11y: 'labelled controls; aria-describedby description and error; role=alert summary linking to fields' },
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
