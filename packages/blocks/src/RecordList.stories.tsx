import type { Story, StoryDefault } from '@ladle/react';
import { useState } from 'react';
import { RecordList } from './RecordList.tsx';
import { COMPUTED, COMPUTED_RECORD } from './testing/computed.ts';
import { createFakeServer, errorResponse } from './testing/fakeServer.ts';
import { FIELD_TYPES } from './testing/fixtures.ts';
import { FakeBlocks, ROUTES, sampleServer } from './testing/harness.tsx';

/** Keyboard and ARIA notes: each component's descriptor `a11y` (Ladle's descriptor panel, spec p2/09 K6). */
export default {
  title: 'blocks/RecordList',
  meta: { components: ['kn.record-list'] },
} satisfies StoryDefault;

const FILTERS = [
  { field: 'title', control: 'text', op: 'icontains', label: 'Title' },
  {
    field: 'done',
    control: 'select',
    op: 'eq',
    label: 'Status',
    options: [
      { value: 'all', label: 'All' },
      { value: 'open', label: 'Open', filterValue: 'false' },
      { value: 'done', label: 'Done', filterValue: 'true' },
    ],
  },
] as const;

export const Default: Story = () => {
  const [server] = useState(() => sampleServer());
  return (
    <FakeBlocks server={server}>
      <RecordList
        collection="tasks"
        routes={ROUTES}
        columns={['title', 'owner', 'estimate', 'done', 'dueOn']}
        filters={FILTERS}
        rowActions={['edit', 'delete']}
      />
    </FakeBlocks>
  );
};

export const FixedView: Story = () => {
  const [server] = useState(() => sampleServer());
  return (
    <FakeBlocks server={server}>
      <RecordList
        collection="tasks"
        routes={ROUTES}
        title="Open tasks"
        defaultSort="-title"
        fixedFilters={[{ field: 'done', op: 'eq', value: false }]}
      />
    </FakeBlocks>
  );
};

export const Misconfigured: Story = () => {
  const [server] = useState(() => sampleServer());
  return (
    <FakeBlocks server={server}>
      <RecordList collection="tasks" routes={ROUTES} fixedFilters={[{ field: 'done', op: 'unknown', value: false }]} />
    </FakeBlocks>
  );
};

export const Empty: Story = () => {
  const [server] = useState(() => sampleServer());
  return (
    <FakeBlocks server={server}>
      <RecordList collection="readings" routes={ROUTES} />
    </FakeBlocks>
  );
};

export const Loading: Story = () => {
  const [server] = useState(() => sampleServer({ hang: true }));
  return (
    <FakeBlocks server={server}>
      <RecordList collection="tasks" routes={ROUTES} />
    </FakeBlocks>
  );
};

export const LoadError: Story = () => {
  const [server] = useState(() =>
    sampleServer({
      intercept: (request) =>
        request.path === '/api/tasks'
          ? errorResponse(500, 'INTERNAL_ERROR', 'Internal Server Error', {}, 'req-story')
          : undefined,
    }),
  );
  return (
    <FakeBlocks server={server}>
      <RecordList collection="tasks" routes={ROUTES} />
    </FakeBlocks>
  );
};

export const ComputedValues: Story = () => {
  const [server] = useState(() =>
    createFakeServer({ collections: [{ schema: COMPUTED, records: [COMPUTED_RECORD] }], fieldTypes: FIELD_TYPES }),
  );
  return (
    <FakeBlocks server={server}>
      <RecordList collection="computations" routes={ROUTES} />
    </FakeBlocks>
  );
};
