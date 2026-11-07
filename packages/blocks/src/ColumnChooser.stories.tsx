import type { Story, StoryDefault } from '@ladle/react';
import { useState } from 'react';
import { ColumnChooser } from './index.ts';
import { dealsServer, FakeBlocks } from './testing/harness.tsx';

/** Keyboard and ARIA notes: each component's descriptor `a11y` (Ladle's descriptor panel, spec p2/09 K6). */
export default {
  title: 'blocks/ColumnChooser',
  meta: { components: ['kn.column-chooser'] },
} satisfies StoryDefault;

export const Default: Story = () => {
  const [server] = useState(() => dealsServer());
  const [value, setValue] = useState<string[]>(['title', 'amount']);
  return (
    <FakeBlocks server={server}>
      <div className="flex flex-col gap-2 p-4 text-fg">
        <ColumnChooser collection="deals" value={value} onChange={setValue} />
        <output>{value.join(', ')}</output>
      </div>
    </FakeBlocks>
  );
};
