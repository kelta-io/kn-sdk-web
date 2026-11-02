import type { Story, StoryDefault } from '@ladle/react';
import { VisuallyHidden } from './VisuallyHidden.tsx';

/** Keyboard and ARIA notes: each component's descriptor `a11y` (Ladle's descriptor panel, spec p2/09 K6). */
export default { title: 'ui/VisuallyHidden', meta: { components: ['kn.visually-hidden'] } } satisfies StoryDefault;

export const Default: Story = () => (
  <p>
    Visible text <VisuallyHidden>and text only a screen reader hears</VisuallyHidden>
  </p>
);
