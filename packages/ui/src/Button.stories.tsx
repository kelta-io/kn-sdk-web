import type { Story, StoryDefault } from '@ladle/react';
import { Button } from './Button.tsx';
import { Icon } from './Icon.tsx';

/**
 * Keyboard: Tab focuses; Enter and Space activate; a disabled button is skipped. ARIA: a native
 * `button` (or a link with `asChild`); an icon-only button has `aria-label`.
 */
export default {
  title: 'ui/Button',
  meta: { a11y: 'native button; aria-label on icon-only buttons; asChild renders a link' },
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
