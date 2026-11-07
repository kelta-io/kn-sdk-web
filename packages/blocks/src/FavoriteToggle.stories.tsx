import type { Story, StoryDefault } from '@ladle/react';
import { FavoriteToggle } from './FavoriteToggle.tsx';
import { FakeBlocks, sampleServer } from './testing/harness.tsx';

/** Keyboard and ARIA notes: each component's descriptor `a11y` (Ladle's descriptor panel, spec p2/09 K6). */
export default {
  title: 'blocks/FavoriteToggle',
  meta: { components: ['kn.favorite-toggle'] },
} satisfies StoryDefault;

export const Default: Story = () => (
  <FakeBlocks server={sampleServer()}>
    <FavoriteToggle route="core.app.home" />
  </FakeBlocks>
);
