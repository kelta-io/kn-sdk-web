import type { Story, StoryDefault } from '@ladle/react';
import { Checkbox, Switch } from './Checkbox.tsx';
import { Label } from './form.tsx';

/** Keyboard and ARIA notes: each component's descriptor `a11y` (Ladle's descriptor panel, spec p2/09 K6). */
export default {
  title: 'ui/Checkbox',
  meta: { components: ['kn.checkbox', 'kn.switch'] },
} satisfies StoryDefault;

export const Default: Story = () => (
  <div className="flex items-center gap-2 p-4">
    <Checkbox id="s-check" defaultChecked />
    <Label htmlFor="s-check">Active</Label>
  </div>
);

export const Disabled: Story = () => (
  <div className="flex items-center gap-2 p-4">
    <Checkbox id="s-check-off" disabled />
    <Label htmlFor="s-check-off">Locked</Label>
  </div>
);

export const SwitchControl: Story = () => (
  <div className="flex items-center gap-2 p-4">
    <Switch id="s-switch" />
    <Label htmlFor="s-switch">Show system collections</Label>
  </div>
);

export const SwitchDisabled: Story = () => (
  <div className="flex items-center gap-2 p-4">
    <Switch id="s-switch-off" disabled defaultChecked />
    <Label htmlFor="s-switch-off">Locked on</Label>
  </div>
);
