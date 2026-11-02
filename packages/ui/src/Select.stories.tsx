import type { Story, StoryDefault } from '@ladle/react';
import { Label } from './form.tsx';
import { Select } from './Select.tsx';

/** Keyboard and ARIA notes: each component's descriptor `a11y` (Ladle's descriptor panel, spec p2/09 K6). */
export default {
  title: 'ui/Select',
  meta: { components: ['kn.select'] },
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
