import type { Story, StoryDefault } from '@ladle/react';
import { Button } from './Button.tsx';
import { Icon } from './Icon.tsx';

/** Keyboard and ARIA notes: each component's descriptor `a11y` (Ladle's descriptor panel, spec p2/09 K6). */
export default {
  title: 'ui/Button',
  meta: { components: ['kn.button'] },
} satisfies StoryDefault;

export const Variants: Story = () => (
  <div className="flex flex-wrap gap-2 p-4">
    <Button>Save</Button>
    <Button variant="secondary">Cancel</Button>
    <Button variant="ghost">More</Button>
    <Button variant="danger">Delete</Button>
    <Button variant="link">Learn more</Button>
  </div>
);

export const Sizes: Story = () => (
  <div className="flex flex-wrap items-center gap-2 p-4">
    <Button size="sm">Small</Button>
    <Button size="md">Medium</Button>
    <Button size="icon" aria-label="Settings">
      <Icon name="settings" />
    </Button>
  </div>
);

export const Disabled: Story = () => (
  <div className="flex gap-2 p-4">
    <Button disabled>Save</Button>
    <Button variant="secondary" disabled>
      Cancel
    </Button>
  </div>
);

export const AsLink: Story = () => (
  <div className="p-4">
    <Button asChild>
      <a href="#new">
        <Icon name="plus" />
        New
      </a>
    </Button>
  </div>
);
