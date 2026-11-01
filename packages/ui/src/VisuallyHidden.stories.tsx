import type { Story, StoryDefault } from '@ladle/react';
import { VisuallyHidden } from './VisuallyHidden.tsx';

export default { title: 'ui/VisuallyHidden' } satisfies StoryDefault;

/** Keyboard: not focusable. ARIA: none; screen readers read the text in place. */
export const Default: Story = () => (
  <p>
    Visible text <VisuallyHidden>and text only a screen reader hears</VisuallyHidden>
  </p>
);
