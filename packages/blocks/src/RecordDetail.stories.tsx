import type { Story, StoryDefault } from '@ladle/react';
import { useState } from 'react';
import { RecordDetail } from './RecordDetail.tsx';
import { id } from './testing/fixtures.ts';
import { FakeBlocks, ROUTES, sampleServer } from './testing/harness.tsx';

/**
 * Keyboard: Tab reaches Edit, the "More actions" menu button (Enter, Space or Down opens it;
 * arrows move; Escape closes), then each editable field's button. Enter on a field opens its
 * control; Enter (Ctrl+Enter in a multi-line control) or leaving the field saves; Escape cancels.
 * ARIA: the display value is the `h1`; fields are a description list; the menu is a WAI-ARIA
 * menu button; delete confirms in an `alertdialog`.
 */
export default {
  title: 'blocks/RecordDetail',
  meta: { a11y: 'h1 display value; dl of fields; inline edit buttons; menu button; alertdialog confirm' },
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
