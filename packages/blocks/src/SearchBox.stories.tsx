import type { Story, StoryDefault } from '@ladle/react';
import { useState } from 'react';
import { SearchBox } from './SearchBox.tsx';

/**
 * Keyboard: a native search input; Escape clears it. The search runs 300 ms after typing stops.
 * ARIA: named by its label; the results count is announced by the page.
 */
export default {
  title: 'blocks/SearchBox',
  meta: { a11y: 'native search input with an accessible name; debounced' },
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
