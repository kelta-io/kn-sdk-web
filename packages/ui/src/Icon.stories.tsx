import type { Story, StoryDefault } from '@ladle/react';
import { ICON_NAMES, Icon } from './Icon.tsx';

/**
 * Keyboard: not focusable. ARIA: decorative (`aria-hidden`) without a label; `role="img"` with
 * one. An unknown name renders the default icon (route rows name icons as data).
 */
export default {
  title: 'ui/Icon',
  meta: { a11y: 'aria-hidden unless labelled' },
} satisfies StoryDefault;

export const EveryIcon: Story = () => (
  <ul className="m-0 grid list-none grid-cols-6 gap-3 p-4 text-fg">
    {ICON_NAMES.map((name) => (
      <li key={name} className="flex flex-col items-center gap-1 text-xs">
        <Icon name={name} className="size-5" />
        {name}
      </li>
    ))}
  </ul>
);

export const Labelled: Story = () => (
  <div className="p-4 text-fg">
    <Icon name="lock" label="Locked" />
  </div>
);

export const UnknownName: Story = () => (
  <div className="p-4 text-fg">
    <Icon name="not-in-the-set" label="Default icon" />
  </div>
);
