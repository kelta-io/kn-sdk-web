import type { Story, StoryDefault } from '@ladle/react';
import { useState } from 'react';
import { RecordDetail } from './RecordDetail.tsx';
import { COMPUTED, COMPUTED_RECORD } from './testing/computed.ts';
import { createFakeServer } from './testing/fakeServer.ts';
import { FIELD_TYPES, id } from './testing/fixtures.ts';
import { FakeBlocks, ROUTES, sampleServer } from './testing/harness.tsx';

/** Keyboard and ARIA notes: each component's descriptor `a11y` (Ladle's descriptor panel, spec p2/09 K6). */
export default {
  title: 'blocks/RecordDetail',
  meta: { components: ['kn.record-detail'] },
} satisfies StoryDefault;

export const Default: Story = () => {
  const [server] = useState(() => sampleServer());
  return (
    <FakeBlocks server={server}>
      <RecordDetail collection="tasks" id={id(1)} routes={ROUTES} />
    </FakeBlocks>
  );
};

export const Loading: Story = () => {
  const [server] = useState(() => sampleServer({ hang: true }));
  return (
    <FakeBlocks server={server}>
      <RecordDetail collection="tasks" id={id(1)} routes={ROUTES} />
    </FakeBlocks>
  );
};

/** A record that is not there: the shell's not-found page in place. */
export const NotFound: Story = () => {
  const [server] = useState(() => sampleServer());
  return (
    <FakeBlocks server={server}>
      <RecordDetail collection="tasks" id={id(404)} routes={ROUTES} />
    </FakeBlocks>
  );
};

/** A read-only collection: no Edit, no inline edit, no Delete. */
export const ReadOnly: Story = () => {
  const [server] = useState(() => sampleServer());
  return (
    <FakeBlocks
      server={server}
      permissions={{
        systemPermissions: {},
        objectPermissions: { tasks: { canCreate: false, canRead: true, canEdit: false, canDelete: false } },
        fieldPermissions: {},
      }}
    >
      <RecordDetail collection="tasks" id={id(2)} routes={ROUTES} />
    </FakeBlocks>
  );
};

export const ComputedValues: Story = () => {
  const [server] = useState(() =>
    createFakeServer({ collections: [{ schema: COMPUTED, records: [COMPUTED_RECORD] }], fieldTypes: FIELD_TYPES }),
  );
  return (
    <FakeBlocks server={server}>
      <RecordDetail collection="computations" id="sample-computed" routes={ROUTES} />
    </FakeBlocks>
  );
};
