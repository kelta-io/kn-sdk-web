import type { Story, StoryDefault } from '@ladle/react';
import { MenuTree } from './MenuTree.tsx';
import { jsonResponse } from './testing/fakeServer.ts';
import { FakeBlocks, sampleServer } from './testing/harness.tsx';

/** Keyboard and ARIA notes: each component's descriptor `a11y` (Ladle's descriptor panel, spec p2/09 K6). */
export default {
  title: 'blocks/MenuTree',
  meta: { components: ['kn.menu-tree'] },
} satisfies StoryDefault;

const ID = '019a3d6e-1111-7c3a-9b1e-4d2f8a6c0301';
const ITEMS = [{ key: 'crm', label: 'CRM', children: [{ key: 'home', label: 'Home', route: 'core.app.home' }] }];

const server = () =>
  sampleServer({
    intercept: (request) => {
      if (request.path.includes('/api/ui-menus/')) {
        return jsonResponse(200, { data: { type: 'ui-menus', id: ID, attributes: { items: ITEMS } } }, { ETag: '"1"' });
      }
      return /\/api\/(ui-routes|components|collections)/.test(request.path)
        ? jsonResponse(200, { data: [] })
        : undefined;
    },
  });

export const Default: Story = () => (
  <FakeBlocks server={server()}>
    <MenuTree id={ID} />
  </FakeBlocks>
);
