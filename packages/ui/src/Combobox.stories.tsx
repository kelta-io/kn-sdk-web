import type { Story, StoryDefault } from '@ladle/react';
import { useState } from 'react';
import { Combobox, type ComboboxOption } from './Combobox.tsx';
import { Label } from './form.tsx';

/**
 * Keyboard: typing searches (300 ms debounce); Down opens the list; Up and Down move; Enter
 * chooses; Escape closes; emptying the text clears the value. ARIA: the WAI-ARIA combobox
 * pattern (`role="combobox"`, `aria-expanded`, `aria-activedescendant`, `listbox`, `option`).
 */
export default {
  title: 'ui/Combobox',
  meta: { a11y: 'WAI-ARIA combobox with listbox; aria-activedescendant; Escape closes' },
} satisfies StoryDefault;

const PEOPLE: readonly ComboboxOption[] = [
  { value: 'p1', label: 'Sam Rivera' },
  { value: 'p2', label: 'Alex Kim' },
  { value: 'p3', label: 'Jo Park' },
];

async function search(query: string): Promise<readonly ComboboxOption[]> {
  return PEOPLE.filter((option) => option.label.toLowerCase().includes(query.toLowerCase()));
}

function Example({ initial, disabled = false }: { initial: string | null; disabled?: boolean }) {
  const [value, setValue] = useState<string | null>(initial);
  return (
    <div className="flex max-w-sm flex-col gap-1.5 p-4">
      <Label id="s-owner-label" htmlFor="s-owner">
        Owner
      </Label>
      <Combobox
        id="s-owner"
        value={value}
        selectedLabel={PEOPLE.find((option) => option.value === value)?.label ?? null}
        onChange={setValue}
        search={search}
        disabled={disabled}
        placeholder="Search people"
      />
    </div>
  );
}

export const Default: Story = () => <Example initial={null} />;
export const Selected: Story = () => <Example initial="p2" />;
export const Disabled: Story = () => <Example initial="p1" disabled />;
