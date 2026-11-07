import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { MenuTree } from './MenuTree.tsx';
import { type FakeRequest, jsonResponse } from './testing/fakeServer.ts';
import { sampleServer } from './testing/harness.tsx';
import { renderBlock } from './testing/render.tsx';

const ID = '019a3d6e-1111-7c3a-9b1e-4d2f8a6c0301';
const ITEMS = [
  { key: 'crm', label: 'CRM', children: [{ key: 'home', route: 'core.app.home' }] },
  { key: 'tail', route: 'core.app.home' },
];

function menus(refusal?: Response) {
  return (request: FakeRequest): Response | undefined => {
    if (request.path.includes(`/api/ui-menus/${ID}`)) {
      if (request.method === 'PATCH') {
        return refusal ?? jsonResponse(200, { data: { type: 'ui-menus', id: ID, attributes: { items: [] } } });
      }
      return jsonResponse(200, { data: { type: 'ui-menus', id: ID, attributes: { items: ITEMS } } }, { ETag: '"1"' });
    }
    if (/\/api\/(ui-routes|components|collections)/.test(request.path)) {
      return jsonResponse(200, { data: [] });
    }
    return undefined;
  };
}

describe('MenuTree', () => {
  it('saves nesting: an indented item stays a group child', async () => {
    const user = userEvent.setup();
    const server = sampleServer({ intercept: menus() });
    renderBlock(<MenuTree id={ID} />, { server });
    await user.click(await screen.findByTestId('menu-tree-item-tail-indent'));
    await user.click(screen.getByTestId('menu-tree-save'));
    await waitFor(() => expect(server.requests.some((r) => r.method === 'PATCH')).toBe(true));
    const patch = server.requests.find((r) => r.method === 'PATCH');
    expect(patch?.headers.get('If-Match')).toBe('"1"');
    expect(patch?.body).toMatchObject({
      data: { attributes: { items: [{ key: 'crm', children: [{ key: 'home' }, { key: 'tail' }] }] } },
    });
  });

  it('shows a refusal at its item', async () => {
    const user = userEvent.setup();
    const refusal = jsonResponse(400, {
      errors: [
        {
          status: '400',
          code: 'INVALID',
          detail: 'No such route',
          source: { pointer: '/data/attributes/items/1/route' },
        },
      ],
    });
    renderBlock(<MenuTree id={ID} />, { server: sampleServer({ intercept: menus(refusal) }) });
    await user.click(await screen.findByTestId('menu-tree-add'));
    await user.click(screen.getByTestId('menu-tree-save'));
    expect(await screen.findByTestId('menu-tree-item-tail-error')).toHaveTextContent('No such route');
  });
});
