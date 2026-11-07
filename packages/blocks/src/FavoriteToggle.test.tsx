import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { FavoriteToggle } from './FavoriteToggle.tsx';
import { errorResponse, type FakeRequest, jsonResponse } from './testing/fakeServer.ts';
import { sampleServer } from './testing/harness.tsx';
import { renderBlock } from './testing/render.tsx';

const ROW = { type: 'ui-menus', id: '019a3d6e-1111-7c3a-9b1e-4d2f8a6c0302' };

function personal(items: unknown[] | null, conflicts = 0) {
  let left = conflicts;
  return (request: FakeRequest): Response | undefined => {
    if (!request.path.includes('/api/me/ui-menus')) {
      return undefined;
    }
    if (request.method === 'GET') {
      if (items === null) return jsonResponse(200, { data: [] });
      const row = { ...ROW, attributes: { items } };
      return request.path.endsWith(ROW.id)
        ? jsonResponse(200, { data: row }, { ETag: '"2"' })
        : jsonResponse(200, { data: [row] });
    }
    if (left > 0) {
      left -= 1;
      return errorResponse(409, 'STALE_WRITE', 'The row changed');
    }
    return jsonResponse(request.method === 'POST' ? 201 : 200, { data: { ...ROW, attributes: { items: [] } } });
  };
}

describe('FavoriteToggle', () => {
  it('creates the menu with the first favorite', async () => {
    const user = userEvent.setup();
    const server = sampleServer({ intercept: personal(null) });
    renderBlock(<FavoriteToggle route="core.app.home" />, { server });
    const toggle = await screen.findByTestId('favorite-toggle');
    await waitFor(() => expect(toggle).toBeEnabled());
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await user.click(toggle);
    await waitFor(() => expect(server.requests.some((request) => request.method === 'POST')).toBe(true));
    const post = server.requests.find((request) => request.method === 'POST');
    expect(post?.body).toMatchObject({
      data: { type: 'ui-menus', attributes: { items: [{ key: 'favorite-1', route: 'core.app.home' }] } },
    });
  });

  it('sends If-Match, and on a stale write reads the row and applies the change once more', async () => {
    const user = userEvent.setup();
    const server = sampleServer({ intercept: personal([{ key: 'a', route: 'core.app.home' }], 1) });
    renderBlock(<FavoriteToggle route="core.app.home" />, { server });
    const toggle = await screen.findByTestId('favorite-toggle');
    await waitFor(() => expect(toggle).toHaveAttribute('aria-pressed', 'true'));
    await user.click(toggle);
    await waitFor(() => expect(server.requests.filter((r) => r.method === 'PATCH')).toHaveLength(2));
    const patches = server.requests.filter((r) => r.method === 'PATCH');
    expect(patches.every((r) => r.headers.get('If-Match') === '"2"')).toBe(true);
    expect(patches[1]?.body).toMatchObject({ data: { attributes: { items: [] } } });
  });

  it('renders nothing with no route and no current page', () => {
    renderBlock(<FavoriteToggle />);
    expect(screen.queryByTestId('favorite-toggle')).toBeNull();
  });
});
