import type { Story, StoryDefault } from '@ladle/react';
import { useState } from 'react';
import { ActionButton } from './ActionButton.tsx';
import { RecordControl } from './RecordControl.tsx';
import { RecordDetail } from './RecordDetail.tsx';
import { RecordField } from './RecordField.tsx';
import { RecordForm } from './RecordForm.tsx';
import { RecordHeader } from './RecordHeader.tsx';
import { RecordSection } from './RecordSection.tsx';
import { RelatedList } from './RelatedList.tsx';
import { RecordPageProvider } from './record-page.tsx';
import { id } from './testing/fixtures.ts';
import { FakeBlocks, ROUTES, sampleServer } from './testing/harness.tsx';

/** Keyboard and ARIA notes: each component's descriptor `a11y` (Ladle's descriptor panel, spec p2/09 K6). */
export default {
  title: 'blocks/RecordPage',
  meta: {
    components: [
      'kn.action-button',
      'kn.record-control',
      'kn.record-detail',
      'kn.record-field',
      'kn.record-form',
      'kn.record-header',
      'kn.record-page-provider',
      'kn.record-section',
      'kn.related-list',
    ],
  },
} satisfies StoryDefault;

export const ArrangedDetail: Story = () => {
  const [server] = useState(() => sampleServer());
  return (
    <FakeBlocks server={server}>
      <RecordPageProvider
        routes={ROUTES}
        slotActions={[{ key: 'report', label: 'Open the report', route: 'app.records' }]}
        tabs={[{ name: 'history', label: 'History', content: 'No changes yet' }]}
        rail={<ActionButton label="All tasks" icon="list" route="app.records" params={{ collection: 'tasks' }} />}
      >
        <RecordDetail
          collection="people"
          id={id(101)}
          header={<RecordHeader titleFields={['name']} metaFields={['email']} />}
          body={
            <>
              <RecordSection title="Contact">
                <RecordField field="name" label="Full name" />
                <RecordField field="email" help="Used for reminders" readOnly span={2} />
              </RecordSection>
              <RelatedList
                collection="tasks"
                field="owner"
                columns={['title', 'dueOn']}
                title="Their tasks"
                limit={1}
              />
            </>
          }
        />
      </RecordPageProvider>
    </FakeBlocks>
  );
};

export const ArrangedForm: Story = () => {
  const [server] = useState(() => sampleServer());
  return (
    <FakeBlocks server={server}>
      <RecordPageProvider routes={ROUTES}>
        <RecordForm
          collection="people"
          id={id(101)}
          sections={
            <RecordSection title="Contact" columns={1}>
              <RecordControl field="name" label="Full name" />
              <RecordControl field="email" readOnly />
            </RecordSection>
          }
        />
      </RecordPageProvider>
    </FakeBlocks>
  );
};
