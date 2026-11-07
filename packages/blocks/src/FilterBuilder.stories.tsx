import type { Story, StoryDefault } from '@ladle/react';
import { useState } from 'react';
import { type Condition, FilterBuilder } from './index.ts';
import { dealsServer, FakeBlocks } from './testing/harness.tsx';

/** Keyboard and ARIA notes: each component's descriptor `a11y` (Ladle's descriptor panel, spec p2/09 K6). */
export default {
  title: 'blocks/FilterBuilder',
  meta: { components: ['kn.filter-builder'] },
} satisfies StoryDefault;

export const Empty: Story = () => {
  const [server] = useState(() => dealsServer());
  const [value, setValue] = useState<Condition[]>([]);
  return (
    <FakeBlocks server={server}>
      <div className="flex flex-col gap-2 p-4 text-fg">
        <FilterBuilder collection="deals" value={value} onChange={setValue} />
        <output>{JSON.stringify(value)}</output>
      </div>
    </FakeBlocks>
  );
};

export const WithConditions: Story = () => {
  const [server] = useState(() => dealsServer());
  return (
    <FakeBlocks server={server}>
      <div className="p-4">
        <FilterBuilder
          collection="deals"
          value={[
            { field: 'stage', op: 'in', value: ['open', 'won'] },
            { field: 'amount', op: 'gte', value: 15 },
          ]}
        />
      </div>
    </FakeBlocks>
  );
};
