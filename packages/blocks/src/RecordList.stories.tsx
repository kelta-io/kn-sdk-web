import type { Story, StoryDefault } from '@ladle/react';
import { useState } from 'react';
import { RecordList } from './RecordList.tsx';
import { errorResponse } from './testing/fakeServer.ts';
import { FakeBlocks, ROUTES, sampleServer } from './testing/harness.tsx';

/**
 * Keyboard: Tab reaches the search box, each filter, every column's sort button (Enter or Space
 * sorts), each row's link to its record, the row's Edit and Delete buttons, then Previous and
 * Next. ARIA: the table is labelled by the collection's name; sortable headers carry `aria-sort`;
 * the results region is `aria-busy` while it loads; pagination is a labelled `nav`.
 */
export default {
  title: 'blocks/RecordList',
  meta: { a11y: 'table with aria-sort headers; labelled filters; labelled pagination nav; aria-busy while loading' },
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
