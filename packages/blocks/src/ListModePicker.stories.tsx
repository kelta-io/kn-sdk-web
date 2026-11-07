import type { Story, StoryDefault } from '@ladle/react';
import { useState } from 'react';
import { type ListMode, ListModePicker } from './index.ts';

/** Keyboard and ARIA notes: each component's descriptor `a11y` (Ladle's descriptor panel, spec p2/09 K6). */
export default {
  title: 'blocks/ListModePicker',
  meta: { components: ['kn.list-mode-picker'] },
} satisfies StoryDefault;

export const Default: Story = () => {
  const [mode, setMode] = useState<ListMode>('table');
  return (
    <div className="flex flex-col gap-2 p-4 text-fg">
      <ListModePicker value={mode} onChange={setMode} />
      <output>{mode}</output>
    </div>
  );
};

export const TwoModes: Story = () => (
  <div className="p-4">
    <ListModePicker value="kanban" modes={['table', 'kanban']} />
  </div>
);
