import type { Story, StoryDefault } from '@ladle/react';
import { useState } from 'react';
import { SearchBox } from './SearchBox.tsx';

/** Keyboard and ARIA notes: each component's descriptor `a11y` (Ladle's descriptor panel, spec p2/09 K6). */
export default {
  title: 'blocks/SearchBox',
  meta: { components: ['kn.search-box'] },
} satisfies StoryDefault;

export const Default: Story = () => {
  const [query, setQuery] = useState('');
  return (
    <div className="flex flex-col gap-2 p-4 text-fg">
      <SearchBox label="Search tasks" placeholder="Search" onSearch={setQuery} />
      <output>{query === '' ? 'Nothing searched yet' : `Searching for "${query}"`}</output>
    </div>
  );
};

export const WithValue: Story = () => (
  <div className="p-4">
    <SearchBox label="Search tasks" initialValue="release" onSearch={() => {}} />
  </div>
);
