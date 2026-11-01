import type { Story, StoryDefault } from '@ladle/react';
import { Label } from './form.tsx';
import { Select } from './Select.tsx';

/**
 * Keyboard: Space, Enter or the arrows open it; arrows move; Enter selects; Escape closes; typing
 * jumps. ARIA: a `combobox` trigger with a `listbox` of `option`s. Phase 1 pages use the native
 * select; this story keeps Radix Select's injected style under the CSP check.
 */
export default {
  title: 'ui/Select',
  meta: { a11y: 'combobox trigger; listbox of options; labelled' },
} satisfies StoryDefault;

const OPTIONS = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
];

export const Default: Story = () => (
  <div className="flex max-w-xs flex-col gap-1.5 p-4">
    <Label htmlFor="s-theme">Theme</Label>
    <Select id="s-theme" options={OPTIONS} defaultValue="system" />
  </div>
);

export const Disabled: Story = () => (
  <div className="flex max-w-xs flex-col gap-1.5 p-4">
    <Label htmlFor="s-theme-off">Theme</Label>
    <Select id="s-theme-off" options={OPTIONS} defaultValue="dark" disabled />
  </div>
);
