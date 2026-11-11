/** `kn.record-list` with `views` (spec p2/28): saved views, URL state, multi-sort, grouping, modes. */
import { etagOf, type PrincipalPermissions } from '@kn/sdk';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RecordList } from './RecordList.tsx';
import { errorResponse, type FakeServer, type FakeServerOptions } from './testing/fakeServer.ts';
import { ALL_ALLOWED, DEAL_RECORDS, id, listView } from './testing/fixtures.ts';
import { dealsServer, ROUTES, sampleServer } from './testing/harness.tsx';
import { renderBlock } from './testing/render.tsx';

const PAGE = { route: ROUTES.list, params: { collection: 'deals' } };

function listRequests(server: FakeServer, collection = 'deals') {
  return server.requests.filter((request) => request.method === 'GET' && request.path === `/api/${collection}`);
}

function lastList(server: FakeServer, collection = 'deals'): URLSearchParams {
  const last = listRequests(server, collection).at(-1);
  if (last === undefined) throw new Error('no list request');
  return last.url.searchParams;
}

function lastQuery(navigate: ReturnType<typeof renderBlock>['navigate']): Record<string, string> | undefined {
  return navigate.mock.calls.at(-1)?.[2]?.query;
}

const MEMBER: PrincipalPermissions = {
  systemPermissions: {},
  objectPermissions: { 'list-views': { canCreate: false, canRead: true, canEdit: false, canDelete: false } },
  fieldPermissions: {},
};

afterEach(() => {
  vi.useRealTimers();
});

describe('RecordList with views', () => {
  it('opens a clean URL on the personal default, over the shared default', async () => {
    const server = dealsServer({
      listViews: {
        shared: [
          listView(id(901), 'deals', {
            name: 'alpha',
            displayName: 'Alpha only',
            isDefault: true,
            columns: ['title', 'amount'],
            filters: [{ field: 'title', op: 'eq', value: 'Alpha' }],
          }),
        ],
        personal: [
          listView(id(902), 'deals', {
            name: 'beta',
            displayName: 'Beta only',
            isDefault: true,
            columns: ['title', 'amount'],
            filters: [{ field: 'title', op: 'eq', value: 'Beta' }],
          }),
        ],
      },
    });
    renderBlock(<RecordList collection="deals" routes={ROUTES} views />, { server });
    await waitFor(() => expect(screen.getAllByTestId(/^row-/)).toHaveLength(1));
    expect(screen.getByTestId('row-0')).toHaveTextContent('Beta');
    expect(lastList(server).get('filter[title][eq]')).toBe('Beta');
    expect(screen.getByTestId('view-selector')).toHaveTextContent('Beta only');
    // The views are read by the collection's id, before any record.
    const first = server.requests.findIndex((request) => request.path === '/api/deals');
    const views = server.requests.findIndex((request) => request.path === '/api/me/list-views');
    expect(views).toBeGreaterThanOrEqual(0);
    expect(views).toBeLessThan(first);
    expect(server.requests[views]?.url.searchParams.get('filter[collectionId][eq]')).toBe('deals');
  });

  it('lets the URL win: a view by id, then its filter, sort and page size', async () => {
    const server = dealsServer({
      listViews: {
        shared: [
          listView(id(901), 'deals', {
            name: 'alpha',
            displayName: 'Alpha only',
            columns: ['title', 'amount'],
            filters: [{ field: 'title', op: 'eq', value: 'Alpha' }],
          }),
        ],
      },
    });
    const filter = JSON.stringify([{ field: 'stage', op: 'eq', value: 'won' }]);
    renderBlock(<RecordList collection="deals" routes={ROUTES} views />, {
      server,
      query: { view: id(901), filter, sort: '-amount', pageSize: '10' },
    });
    await waitFor(() => expect(screen.getAllByTestId(/^row-/)).toHaveLength(1));
    expect(screen.getByTestId('row-0')).toHaveTextContent('Gamma');
    const sent = lastList(server);
    expect(sent.get('filter[stage][eq]')).toBe('won');
    expect(sent.has('filter[title][eq]')).toBe(false);
    expect(sent.get('sort')).toBe('-amount');
    expect(sent.get('page[size]')).toBe('10');
    expect(screen.getByTestId('header-amount')).toHaveAttribute('aria-sort', 'descending');
    // The view's columns stay: the URL named none.
    expect(within(screen.getByTestId('data-table')).getAllByRole('columnheader')).toHaveLength(2);
  });

  it('clamps a page size to query.page-size.max-http and offers ui.list.page-sizes', async () => {
    const server = dealsServer();
    renderBlock(<RecordList collection="deals" routes={ROUTES} views />, {
      server,
      query: { pageSize: '900' },
      settings: { 'ui.list.page-sizes': [5, 15], 'query.page-size.max-http': 200 },
    });
    await screen.findByTestId('data-table');
    expect(lastList(server).get('page[size]')).toBe('200');
    const sizes = screen.getByRole('combobox', { name: 'Rows per page' });
    expect(
      within(sizes)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['5', '15']);
  });

  it('reads nothing for a view whose filter names a field that is gone', async () => {
    const server = dealsServer({
      listViews: {
        personal: [
          listView(id(903), 'deals', {
            name: 'gone',
            displayName: 'Gone',
            columns: ['title'],
            filters: [{ field: 'gone', op: 'eq', value: 'x' }],
          }),
        ],
      },
    });
    renderBlock(<RecordList collection="deals" routes={ROUTES} views />, { server, query: { view: id(903) } });
    expect(await screen.findByTestId('view-unavailable')).toBeInTheDocument();
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(listRequests(server)).toEqual([]);
    expect(server.requests.some((request) => request.path.endsWith('/_aggregate'))).toBe(false);
  });

  it('reads nothing for a view the URL names that does not exist', async () => {
    const server = dealsServer();
    renderBlock(<RecordList collection="deals" routes={ROUTES} views />, { server, query: { view: id(999) } });
    expect(await screen.findByTestId('view-unavailable')).toHaveTextContent('does not exist');
    expect(listRequests(server)).toEqual([]);
  });

  it('reads nothing for a filter parameter that is not JSON', async () => {
    const server = dealsServer();
    renderBlock(<RecordList collection="deals" routes={ROUTES} views />, { server, query: { filter: '[nope' } });
    expect(await screen.findByTestId('view-unavailable')).toBeInTheDocument();
    expect(listRequests(server)).toEqual([]);
  });

  it('sorts on several fields with Shift and writes the sort to the URL', async () => {
    const user = userEvent.setup();
    const server = dealsServer();
    const { navigate } = renderBlock(<RecordList collection="deals" routes={ROUTES} views />, {
      server,
      current: PAGE,
    });
    await screen.findByTestId('data-table');
    await user.click(within(screen.getByTestId('header-stage')).getByRole('button'));
    await user.keyboard('{Shift>}');
    await user.click(within(screen.getByTestId('header-amount')).getByRole('button'));
    await user.keyboard('{/Shift}');
    await waitFor(() => expect(lastList(server).get('sort')).toBe('stage,amount'));
    expect(lastQuery(navigate)).toEqual({ sort: 'stage,amount' });
    expect(navigate.mock.calls.at(-1)?.slice(0, 2)).toEqual([PAGE.route, PAGE.params]);
    expect(navigate.mock.calls.at(-1)?.[2]?.replace).toBe(true);
    expect(screen.getByTestId('header-stage')).toHaveAttribute('aria-sort', 'ascending');
    expect(screen.getByTestId('header-amount')).toHaveAttribute('aria-sort', 'none');
    expect(screen.getByTestId('header-amount')).toHaveTextContent('2');
    // Shift+Enter on a header flips a level.
    within(screen.getByTestId('header-amount')).getByRole('button').focus();
    await user.keyboard('{Shift>}{Enter}{/Shift}');
    await waitFor(() => expect(lastList(server).get('sort')).toBe('stage,-amount'));
  });

  it('filters with the builder: conditions ANDed, written to the URL', async () => {
    const user = userEvent.setup();
    const server = dealsServer();
    const { navigate } = renderBlock(<RecordList collection="deals" routes={ROUTES} views />, {
      server,
      current: PAGE,
    });
    await screen.findByTestId('data-table');
    await user.click(screen.getByTestId('filter-add'));
    const first = screen.getByTestId('filter-row-0');
    await user.selectOptions(within(first).getByLabelText('Field'), 'stage');
    await user.type(within(first).getByLabelText('Value'), 'open');
    await user.click(screen.getByTestId('filter-add'));
    const second = screen.getByTestId('filter-row-1');
    await user.selectOptions(within(second).getByLabelText('Field'), 'amount');
    await user.selectOptions(within(second).getByLabelText('Operator'), 'gt');
    await user.type(within(second).getByLabelText('Value'), '15');
    await waitFor(() => expect(screen.getAllByTestId(/^row-/)).toHaveLength(1));
    expect(screen.getByTestId('row-0')).toHaveTextContent('Beta');
    const sent = lastList(server);
    expect(sent.get('filter[stage][eq]')).toBe('open');
    expect(sent.get('filter[amount][gt]')).toBe('15');
    expect(JSON.parse(lastQuery(navigate)?.filter ?? '[]')).toEqual([
      { field: 'stage', op: 'eq', value: 'open' },
      { field: 'amount', op: 'gt', value: 15 },
    ]);
    await user.click(screen.getByTestId('filter-remove-1'));
    await waitFor(() => expect(lastList(server).has('filter[amount][gt]')).toBe(false));
  });

  it('chooses and orders columns by keyboard and never hides the last one', async () => {
    const user = userEvent.setup();
    const server = dealsServer();
    const { navigate } = renderBlock(<RecordList collection="deals" routes={ROUTES} views columns={['title']} />, {
      server,
      current: PAGE,
    });
    await screen.findByTestId('data-table');
    await user.click(screen.getByTestId('column-chooser'));
    expect(await screen.findByTestId('column-toggle-title')).toBeDisabled();
    await user.click(screen.getByTestId('column-toggle-amount'));
    await waitFor(() => expect(lastQuery(navigate)).toEqual({ cols: 'title,amount' }));
    screen.getByTestId('column-up-amount').focus();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(lastQuery(navigate)).toEqual({ cols: 'amount,title' }));
    const headers = within(screen.getByTestId('data-table'))
      .getAllByRole('columnheader')
      .map((header) => header.getAttribute('data-testid'));
    expect(headers).toEqual(['header-amount', 'header-title']);
    expect(screen.getByTestId('column-toggle-amount')).toBeEnabled();
  });

  it('groups with true totals from one aggregate request', async () => {
    const server = dealsServer();
    renderBlock(<RecordList collection="deals" routes={ROUTES} views />, {
      server,
      query: { group: 'stage', pageSize: '1', sort: 'title' },
    });
    const header = await screen.findByTestId('group-header-open');
    await waitFor(() => expect(header).toHaveTextContent('2 records'));
    expect(header).toHaveTextContent('Amount: 30');
    expect(lastList(server).get('sort')).toBe('stage,title');
    const aggregates = server.requests.filter((request) => request.path === '/api/deals/_aggregate');
    expect(aggregates).toHaveLength(1);
    expect(aggregates[0]?.url.searchParams.get('groupBy')).toBe('stage');
    expect(aggregates[0]?.url.searchParams.get('sumOf')).toBe('amount');
    // A header collapses its rows.
    await userEvent.setup().click(header);
    expect(header).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('row-0')).not.toBeInTheDocument();
  });

  it('shows no totals and says why when there are too many groups', async () => {
    const server = dealsServer({ aggregateTooLarge: true });
    renderBlock(<RecordList collection="deals" routes={ROUTES} views />, { server, query: { group: 'stage' } });
    expect(await screen.findByTestId('group-totals-unavailable')).toBeInTheDocument();
    expect(screen.getByTestId('group-header-open')).not.toHaveTextContent('records');
  });

  it('saves the state as a personal view with the collection as a relationship', async () => {
    const user = userEvent.setup();
    const server = dealsServer();
    const { navigate } = renderBlock(<RecordList collection="deals" routes={ROUTES} views />, {
      server,
      current: PAGE,
      query: { sort: '-amount' },
    });
    await screen.findByTestId('data-table');
    await user.click(screen.getByTestId('save-view-button'));
    await user.type(screen.getByLabelText('View name'), 'Big deals!');
    await user.click(screen.getByRole('button', { name: 'Save view' }));
    await waitFor(() => expect(server.views('personal')).toHaveLength(1));
    const post = server.requests.find((request) => request.method === 'POST' && request.path === '/api/me/list-views');
    const body = post?.body as { data: { type: string; attributes: Record<string, unknown>; relationships: unknown } };
    expect(body.data.type).toBe('list-views');
    expect(body.data.relationships).toEqual({ collectionId: { data: { type: 'collections', id: 'deals' } } });
    expect(body.data.attributes).toMatchObject({
      name: 'big-deals',
      displayName: 'Big deals!',
      isDefault: false,
      sort: [{ field: 'amount', direction: 'desc' }],
      filters: [],
      mode: 'table',
    });
    expect(body.data.attributes).not.toHaveProperty('ownerId');
    const created = server.views('personal')[0]?.id;
    await waitFor(() => expect(lastQuery(navigate)).toEqual({ view: created }));
    await waitFor(() => expect(screen.getByTestId('view-selector')).toHaveTextContent('Big deals!'));
  });

  it('gives a member no controls for a shared view, and no Publish', async () => {
    const user = userEvent.setup();
    const server = dealsServer({
      listViews: {
        shared: [listView(id(901), 'deals', { name: 'all', displayName: 'Everything', columns: ['title'] })],
      },
    });
    renderBlock(<RecordList collection="deals" routes={ROUTES} views />, {
      server,
      permissions: MEMBER,
      query: { view: id(901) },
    });
    await screen.findByTestId('data-table');
    expect(screen.queryByTestId('view-actions')).not.toBeInTheDocument();
    expect(screen.queryByTestId('publish-view-button')).not.toBeInTheDocument();
    expect(screen.getByTestId('save-view-button')).toBeInTheDocument();
    await user.click(screen.getByTestId('view-selector'));
    expect(await screen.findByRole('option', { name: 'Everything' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('group', { name: 'Shared views' })).toBeInTheDocument();
  });

  it('publishes a shared view and manages it with list-views permissions', async () => {
    const user = userEvent.setup();
    const server = dealsServer({
      listViews: {
        shared: [listView(id(901), 'deals', { name: 'all', displayName: 'Everything', columns: ['title'] })],
      },
    });
    renderBlock(<RecordList collection="deals" routes={ROUTES} views />, { server, query: { view: id(901) } });
    await screen.findByTestId('data-table');
    await user.click(screen.getByTestId('view-actions'));
    expect(await screen.findByRole('menuitem', { name: 'Rename' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await user.click(screen.getByTestId('publish-view-button'));
    await user.type(screen.getByLabelText('View name'), 'Team');
    await user.click(screen.getByRole('button', { name: 'Publish view' }));
    await waitFor(() => expect(server.views('shared')).toHaveLength(2));
  });

  it('says which view is the default when a second default is refused', async () => {
    const user = userEvent.setup();
    const server = dealsServer({
      listViews: {
        personal: [
          listView(id(904), 'deals', { name: 'first', displayName: 'First', isDefault: true, columns: ['title'] }),
        ],
      },
    });
    renderBlock(<RecordList collection="deals" routes={ROUTES} views />, { server, query: { view: '' } });
    await screen.findByTestId('data-table');
    await user.click(screen.getByTestId('save-view-button'));
    await user.type(screen.getByLabelText('View name'), 'Second');
    await user.click(screen.getByLabelText('Open the list with this view'));
    await user.click(screen.getByRole('button', { name: 'Save view' }));
    expect(await screen.findByText('Another view is already the default: First')).toBeInTheDocument();
  });

  it('switches mode for the user alone: the URL and ui.list.mode-choices, never the view', async () => {
    const user = userEvent.setup();
    const server = dealsServer({
      listViews: {
        shared: [listView(id(901), 'deals', { name: 'all', displayName: 'Everything', columns: ['title'] })],
      },
    });
    const { navigate } = renderBlock(<RecordList collection="deals" routes={ROUTES} views />, {
      server,
      current: PAGE,
      query: { view: id(901) },
    });
    await screen.findByTestId('data-table');
    await user.click(screen.getByTestId('mode-switcher'));
    await user.click(await screen.findByTestId('mode-gallery'));
    expect(await screen.findByTestId('gallery-grid')).toBeInTheDocument();
    expect(lastQuery(navigate)).toEqual({ view: id(901), mode: 'gallery' });
    await waitFor(() => expect(server.ownSettings()).toHaveLength(1));
    expect(server.ownSettings()[0]?.attributes).toEqual({
      key: 'ui.list.mode-choices',
      value: { [id(901)]: 'gallery' },
    });
    expect(server.requests.some((request) => request.method === 'PATCH' && request.path.includes('list-views'))).toBe(
      false,
    );
  });

  describe('a switch before the views answer', () => {
    /** A server whose `list-views` reads wait for `release()`. */
    function slowViews(listViews: NonNullable<FakeServerOptions['listViews']>) {
      let release = (): void => undefined;
      const answered = new Promise<void>((resolve) => {
        release = resolve;
      });
      const server = dealsServer({
        listViews,
        intercept: async (request) => {
          if (request.path === '/api/list-views' || request.path === '/api/me/list-views') await answered;
          return undefined;
        },
      });
      return { server, release: () => act(release) };
    }

    async function switchToGallery(user: ReturnType<typeof userEvent.setup>): Promise<void> {
      await user.click(await screen.findByTestId('mode-switcher'));
      await user.click(await screen.findByTestId('mode-gallery'));
    }

    it('is stored for the view the URL names once it is known (spec p2/28 R7)', async () => {
      const user = userEvent.setup();
      const { server, release } = slowViews({
        shared: [listView(id(901), 'deals', { name: 'all', displayName: 'Everything', columns: ['title'] })],
      });
      const { navigate } = renderBlock(<RecordList collection="deals" routes={ROUTES} views />, {
        server,
        current: PAGE,
        query: { view: id(901) },
      });
      await switchToGallery(user);
      expect(screen.getByTestId('mode-switcher')).toHaveTextContent('Gallery');
      expect(server.ownSettings()).toEqual([]);
      expect(navigate).not.toHaveBeenCalled();
      await release();
      expect(await screen.findByTestId('gallery-grid')).toBeInTheDocument();
      expect(lastQuery(navigate)).toEqual({ view: id(901), mode: 'gallery' });
      await waitFor(() => expect(server.ownSettings()).toHaveLength(1));
      expect(server.ownSettings()[0]?.attributes).toEqual({
        key: 'ui.list.mode-choices',
        value: { [id(901)]: 'gallery' },
      });
    });

    it('keeps the default view a clean URL opens, and is stored for it', async () => {
      const user = userEvent.setup();
      const { server, release } = slowViews({
        shared: [
          listView(id(901), 'deals', { name: 'all', displayName: 'Everything', isDefault: true, columns: ['title'] }),
        ],
      });
      const { navigate } = renderBlock(<RecordList collection="deals" routes={ROUTES} views />, {
        server,
        current: PAGE,
      });
      await switchToGallery(user);
      await release();
      expect(await screen.findByTestId('gallery-grid')).toBeInTheDocument();
      expect(screen.getByTestId('view-selector')).toHaveTextContent('Everything');
      expect(lastQuery(navigate)).toEqual({ view: id(901), mode: 'gallery' });
      await waitFor(() =>
        expect(server.ownSettings()[0]?.attributes).toEqual({
          key: 'ui.list.mode-choices',
          value: { [id(901)]: 'gallery' },
        }),
      );
    });
  });

  it("opens a view in the user's chosen mode", async () => {
    const server = dealsServer({
      listViews: {
        shared: [listView(id(901), 'deals', { name: 'all', displayName: 'Everything', columns: ['title'] })],
      },
    });
    renderBlock(<RecordList collection="deals" routes={ROUTES} views />, {
      server,
      query: { view: id(901) },
      settings: { 'ui.list.mode-choices': { [id(901)]: 'gallery' } },
    });
    expect(await screen.findByTestId('gallery-grid')).toBeInTheDocument();
  });

  it('shows the records as a board, lanes from the picklist and counts from the aggregate', async () => {
    const server = dealsServer();
    renderBlock(<RecordList collection="deals" routes={ROUTES} views />, { server, query: { mode: 'kanban' } });
    const board = await screen.findByTestId('kanban-board', {}, { timeout: 3000 });
    const lanes = within(board)
      .getAllByRole('region')
      .map((lane) => lane.getAttribute('data-testid'));
    expect(lanes).toEqual(['kanban-lane-open', 'kanban-lane-won']);
    expect(within(screen.getByTestId('kanban-lane-open')).getByTestId(`kanban-card-${id(301)}`)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('kanban-lane-open')).toHaveTextContent('2'));
    const aggregate = server.requests.find((request) => request.path === '/api/deals/_aggregate');
    expect(aggregate?.url.searchParams.get('groupBy')).toBe('stage');
  });

  it('moves a card with the menu under If-Match, and snaps a refused move back', async () => {
    const user = userEvent.setup();
    const server = dealsServer();
    renderBlock(<RecordList collection="deals" routes={ROUTES} views />, { server, query: { mode: 'kanban' } });
    await screen.findByTestId('kanban-board', {}, { timeout: 3000 });
    const beta = id(302);
    await user.click(screen.getByTestId(`kanban-move-${beta}`));
    await user.click(await screen.findByRole('menuitem', { name: 'Won' }));
    await waitFor(() =>
      expect(within(screen.getByTestId('kanban-lane-won')).getByTestId(`kanban-card-${beta}`)).toBeInTheDocument(),
    );
    const patch = server.requests.find((request) => request.method === 'PATCH');
    const updatedAt = DEAL_RECORDS[1]?.attributes.updatedAt as string;
    expect(patch?.headers.get('If-Match')).toBe(etagOf(updatedAt));
    expect(patch?.body).toMatchObject({ data: { attributes: { stage: 'won' } } });
  });

  it('snaps a refused move back with an alert', async () => {
    const user = userEvent.setup();
    const server = dealsServer({
      intercept: (request) =>
        request.method === 'PATCH' ? errorResponse(409, 'STALE_WRITE', 'Changed by someone else') : undefined,
    });
    renderBlock(<RecordList collection="deals" routes={ROUTES} views />, { server, query: { mode: 'kanban' } });
    await screen.findByTestId('kanban-board', {}, { timeout: 3000 });
    const beta = id(302);
    await user.click(screen.getByTestId(`kanban-move-${beta}`));
    await user.click(await screen.findByRole('menuitem', { name: 'Won' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Beta was changed by someone else');
    expect(within(screen.getByTestId('kanban-lane-open')).getByTestId(`kanban-card-${beta}`)).toBeInTheDocument();
  });

  it('offers no move to a caller who may not edit', async () => {
    const server = dealsServer();
    renderBlock(<RecordList collection="deals" routes={ROUTES} views />, {
      server,
      query: { mode: 'kanban' },
      permissions: {
        ...ALL_ALLOWED,
        objectPermissions: { deals: { canCreate: false, canRead: true, canEdit: false, canDelete: false } },
      },
    });
    await screen.findByTestId('kanban-board', {}, { timeout: 3000 });
    expect(screen.queryByTestId(`kanban-move-${id(301)}`)).not.toBeInTheDocument();
    expect(screen.getByTestId(`kanban-card-${id(301)}`)).toHaveAttribute('draggable', 'false');
  });

  it('moves a card by drag and drop', async () => {
    const server = dealsServer();
    renderBlock(<RecordList collection="deals" routes={ROUTES} views />, { server, query: { mode: 'kanban' } });
    await screen.findByTestId('kanban-board', {}, { timeout: 3000 });
    const data = new Map<string, string>();
    const dataTransfer = {
      setData: (k: string, v: string) => data.set(k, v),
      getData: (k: string) => data.get(k) ?? '',
    };
    fireEvent.dragStart(screen.getByTestId(`kanban-card-${id(301)}`), { dataTransfer });
    fireEvent.dragOver(screen.getByTestId('kanban-lane-won'), { dataTransfer });
    fireEvent.drop(screen.getByTestId('kanban-lane-won'), { dataTransfer });
    await waitFor(() => expect(server.requests.some((request) => request.method === 'PATCH')).toBe(true));
  });

  it('names the field type a mode needs when there is none', async () => {
    renderBlock(<RecordList collection="tasks" routes={ROUTES} views />, {
      server: sampleServer(),
      query: { mode: 'kanban' },
    });
    expect(await screen.findByTestId('mode-empty')).toHaveTextContent('picklist');
  });

  it("falls back to the table with a notice when a view's lane field is gone", async () => {
    const server = dealsServer({
      listViews: {
        shared: [
          listView(id(905), 'deals', {
            name: 'board',
            displayName: 'Board',
            columns: ['title'],
            mode: 'kanban',
            modeConfig: { kanban: { laneField: 'gone' } },
          }),
        ],
      },
    });
    renderBlock(<RecordList collection="deals" routes={ROUTES} views />, { server, query: { view: id(905) } });
    expect(await screen.findByTestId('data-table')).toBeInTheDocument();
    expect(screen.getByTestId('view-unavailable')).toHaveTextContent('lane field');
  });

  it('places a datetime on its local day in the calendar, reading the visible range', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 0, 15, 12));
    const user = userEvent.setup();
    const server = dealsServer();
    renderBlock(<RecordList collection="deals" routes={ROUTES} views />, {
      server,
      query: { mode: 'calendar' },
      settings: { 'query.page-size.max-http': 2 },
    });
    await screen.findByTestId('calendar-grid', {}, { timeout: 3000 });
    const alpha = new Date('2026-01-16T23:30:00Z');
    const day = `${alpha.getFullYear()}-${String(alpha.getMonth() + 1).padStart(2, '0')}-${String(alpha.getDate()).padStart(2, '0')}`;
    expect(screen.getByTestId(`calendar-day-${day}`)).toHaveTextContent('Alpha');
    const sent = lastList(server);
    expect(sent.get('page[size]')).toBe('2');
    expect(sent.get('filter[dueAt][gte]')).toMatch(/Z$/);
    expect(sent.get('filter[dueAt][lte]')).toMatch(/Z$/);
    expect(screen.queryByTestId('calendar-truncated')).not.toBeInTheDocument();
    await user.click(screen.getByTestId('calendar-next'));
    await waitFor(() => expect(screen.queryByTestId('calendar-day-2026-01-15')).not.toBeInTheDocument());
    await user.click(screen.getByTestId('calendar-today'));
    expect(await screen.findByTestId('calendar-day-2026-01-15')).toHaveAttribute('aria-current', 'date');
    await user.click(screen.getByTestId('calendar-prev'));
    await waitFor(() => expect(screen.queryByTestId('calendar-day-2026-01-31')).not.toBeInTheDocument());
  });

  it('shows an https image and a placeholder for anything else', async () => {
    const server = dealsServer();
    renderBlock(<RecordList collection="deals" routes={ROUTES} views />, { server, query: { mode: 'gallery' } });
    const grid = await screen.findByTestId('gallery-grid', {}, { timeout: 3000 });
    const alpha = within(grid).getByTestId(`gallery-card-${id(301)}`);
    const image = alpha.querySelector('img');
    expect(image).toHaveAttribute('src', 'https://images.example.com/a.png');
    expect(screen.getByTestId(`gallery-placeholder-${id(302)}`)).toHaveTextContent('B');
    expect(screen.getByTestId(`gallery-placeholder-${id(303)}`)).toHaveTextContent('G');
    if (image !== null) fireEvent.error(image);
    expect(await screen.findByTestId(`gallery-placeholder-${id(301)}`)).toHaveTextContent('A');
    expect(alpha).toHaveTextContent('Alpha');
  });
});
