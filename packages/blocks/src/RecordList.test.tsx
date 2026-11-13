import type { ViewRenderDocumentEffectiveLimits } from '@kn/sdk';
import { useQueryClient } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { type FilterSpec, RecordList } from './RecordList.tsx';
import { errorResponse } from './testing/fakeServer.ts';
import { field, id, READINGS, TASK_RECORDS, TASKS } from './testing/fixtures.ts';
import { dealsServer, ROUTES, sampleServer } from './testing/harness.tsx';
import { renderBlock } from './testing/render.tsx';
import type { AdmittedView } from './view-runtime/render.ts';
import { ViewRuntime } from './view-runtime/ViewRuntime.tsx';

// The board's module, counted: a table list must never load it (spec p2/28 C9).
const board = vi.hoisted(() => ({ loads: 0 }));
vi.mock('./list/KanbanBoard.tsx', async (importOriginal) => {
  board.loads += 1;
  return importOriginal();
});

function listRequests(server: ReturnType<typeof sampleServer>, collection = 'tasks') {
  return server.requests.filter((request) => request.method === 'GET' && request.path === `/api/${collection}`);
}

function lastList(server: ReturnType<typeof sampleServer>, collection = 'tasks') {
  const requests = listRequests(server, collection);
  const last = requests[requests.length - 1];
  if (last === undefined) {
    throw new Error('no list request');
  }
  return last.url.searchParams;
}

describe('RecordList', () => {
  it('lists the records with the default columns and test ids', async () => {
    renderBlock(<RecordList collection="tasks" routes={ROUTES} />);
    const table = await screen.findByTestId('data-table');
    expect(screen.getByRole('heading', { level: 1, name: 'Tasks' })).toBeInTheDocument();
    expect(screen.getByTestId('record-list')).toBeInTheDocument();
    expect(within(table).getAllByRole('row')).toHaveLength(4);
    expect(screen.getByTestId('row-0')).toHaveTextContent('Write the release notes');
    // The display field first, then up to seven others, no audit fields.
    const headers = within(table)
      .getAllByRole('columnheader')
      .map((header) => header.getAttribute('data-testid'));
    expect(headers).toEqual([
      'header-title',
      'header-notes',
      'header-estimate',
      'header-budget',
      'header-done',
      'header-dueOn',
      'header-remindAt',
      'header-details',
    ]);
    expect(screen.getByTestId('new-button')).toHaveAttribute('href', '/app.record-new/tasks');
  });

  it('has no New and no row Edit when the routes name no new or edit page', async () => {
    const routes = { list: ROUTES.list, detail: ROUTES.detail };
    renderBlock(<RecordList collection="tasks" routes={routes} rowActions={['edit', 'delete']} />);
    await screen.findByTestId('data-table');
    expect(screen.queryByTestId('new-button')).not.toBeInTheDocument();
    expect(screen.queryByTestId('edit-button-0')).not.toBeInTheDocument();
    expect(screen.getByTestId('delete-button-0')).toBeInTheDocument();
  });

  it('sends no page size: the server default is the setting', async () => {
    const { server } = renderBlock(<RecordList collection="tasks" routes={ROUTES} />);
    await screen.findByTestId('data-table');
    expect(lastList(server).get('page[number]')).toBe('1');
    expect(lastList(server).has('page[size]')).toBe(false);
  });

  it('shows the empty state for a collection without records', async () => {
    renderBlock(<RecordList collection="readings" routes={ROUTES} />);
    expect(await screen.findByTestId('empty-state')).toHaveTextContent('No records yet');
    expect(screen.queryByTestId('data-table')).not.toBeInTheDocument();
  });

  it('shows the references by their display value, read in one in-filter per field', async () => {
    const { server } = renderBlock(<RecordList collection="tasks" routes={ROUTES} columns={['title', 'owner']} />);
    expect(await within(await screen.findByTestId('row-0')).findByText('Sam Rivera')).toBeInTheDocument();
    const people = listRequests(server, 'people');
    expect(people).toHaveLength(1);
    expect(people[0]?.url.searchParams.get('filter[id][in]')).toBe(`${id(101)},${id(102)}`);
    expect(server.requests.some((request) => request.url.searchParams.has('include'))).toBe(false);
  });

  it('searches the display field on the server, case-insensitively', async () => {
    const user = userEvent.setup();
    const { server } = renderBlock(<RecordList collection="tasks" routes={ROUTES} />);
    await screen.findByTestId('data-table');
    await user.type(screen.getByTestId('search-input'), 'RELEASE');
    await waitFor(() => expect(screen.getAllByTestId(/^row-/)).toHaveLength(1));
    expect(lastList(server).get('filter[title][icontains]')).toBe('RELEASE');
  });

  it('searches by id when the collection has no display field', async () => {
    const user = userEvent.setup();
    const { server } = renderBlock(<RecordList collection="readings" routes={ROUTES} />);
    await screen.findByTestId('empty-state');
    await user.type(screen.getByTestId('search-input'), id(7));
    await waitFor(() => expect(lastList(server, 'readings').get('filter[id][eq]')).toBe(id(7)));
    expect(screen.getByTestId('empty-state')).toHaveTextContent('No records match');
  });

  it('hides the search when the display field is not text', async () => {
    const server = sampleServer({
      collections: [{ schema: { ...READINGS, displayField: 'value' }, records: [] }],
    });
    renderBlock(<RecordList collection="readings" routes={ROUTES} />, { server });
    await screen.findByTestId('empty-state');
    expect(screen.queryByTestId('search-input')).not.toBeInTheDocument();
  });

  it('sorts on the server and marks the header with aria-sort', async () => {
    const user = userEvent.setup();
    const { server } = renderBlock(<RecordList collection="tasks" routes={ROUTES} />);
    await screen.findByTestId('data-table');
    const header = screen.getByTestId('header-title');
    expect(header).toHaveAttribute('aria-sort', 'none');

    await user.click(within(header).getByRole('button', { name: 'Title' }));
    await waitFor(() => expect(header).toHaveAttribute('aria-sort', 'ascending'));
    expect(lastList(server).get('sort')).toBe('title');
    await waitFor(() => expect(screen.getByTestId('row-0')).toHaveTextContent('Plan the next sprint'));

    await user.click(within(header).getByRole('button', { name: 'Title' }));
    await waitFor(() => expect(header).toHaveAttribute('aria-sort', 'descending'));
    expect(lastList(server).get('sort')).toBe('-title');
    await waitFor(() => expect(screen.getByTestId('row-0')).toHaveTextContent('Write the release notes'));
  });

  it('applies text, select and toggle filters on the server', async () => {
    const user = userEvent.setup();
    const filters: FilterSpec[] = [
      { field: 'title', control: 'text', op: 'icontains', label: 'Title' },
      {
        field: 'done',
        control: 'select',
        op: 'eq',
        label: 'Status',
        options: [
          { value: 'all', label: 'All' },
          { value: 'done', label: 'Done', filterValue: 'true' },
        ],
      },
      { field: 'budget', control: 'toggle', op: 'isnull', label: 'With no budget too', whenOff: 'false' },
    ];
    const { server } = renderBlock(<RecordList collection="tasks" routes={ROUTES} filters={filters} />);
    await screen.findByTestId('data-table');
    // The toggle is off: `whenOff` applies; the select's first option adds nothing.
    expect(lastList(server).get('filter[budget][isnull]')).toBe('false');
    expect(lastList(server).has('filter[done][eq]')).toBe(false);
    expect(screen.getAllByTestId(/^row-/)).toHaveLength(2);

    await user.click(screen.getByTestId('filter-budget'));
    await waitFor(() => expect(lastList(server).has('filter[budget][isnull]')).toBe(false));

    await user.selectOptions(screen.getByTestId('filter-done'), 'done');
    await waitFor(() => expect(lastList(server).get('filter[done][eq]')).toBe('true'));
    await waitFor(() => expect(screen.getAllByTestId(/^row-/)).toHaveLength(1));

    await user.type(screen.getByTestId('filter-title'), 'access');
    await waitFor(() => expect(lastList(server).get('filter[title][icontains]')).toBe('access'));
    expect(screen.getByLabelText('Title')).toBe(screen.getByTestId('filter-title'));
  });

  it('keeps configured filter precedence over search and supports comma-separated in controls', async () => {
    const user = userEvent.setup();
    const { server, unmount } = renderBlock(
      <RecordList
        collection="tasks"
        routes={ROUTES}
        filters={[{ field: 'title', control: 'text', op: 'icontains', label: 'Title' }]}
      />,
    );
    await screen.findByTestId('data-table');
    await user.type(screen.getByTestId('search-input'), 'release');
    await user.type(screen.getByTestId('filter-title'), 'access');
    await waitFor(() => expect(lastList(server).get('filter[title][icontains]')).toBe('access'));
    unmount();
    const second = renderBlock(
      <RecordList
        collection="tasks"
        routes={ROUTES}
        filters={[{ field: 'title', control: 'text', op: 'in', label: 'Titles' }]}
      />,
    );
    await screen.findByTestId('data-table');
    await user.type(screen.getByTestId('filter-title'), 'One, Two');
    await waitFor(() => expect(lastList(second.server).get('filter[title][in]')).toBe('One,Two'));
  });

  it('leaves out a filter with an unknown operator, with a warning', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { server } = renderBlock(
      <RecordList
        collection="tasks"
        routes={ROUTES}
        filters={[{ field: 'done', control: 'toggle', op: 'between', label: 'Done', whenOff: 'x' }]}
      />,
    );
    await screen.findByTestId('data-table');
    expect([...lastList(server).keys()].some((key) => key.startsWith('filter['))).toBe(false);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("'between'"));
  });

  it('pages with Previous and Next from the list meta', async () => {
    const user = userEvent.setup();
    const { server } = renderBlock(<RecordList collection="tasks" routes={ROUTES} />, {
      server: sampleServer({ pageSize: 2 }),
    });
    await screen.findByTestId('data-table');
    const pagination = screen.getByTestId('pagination');
    expect(pagination).toHaveAccessibleName('Pagination, Tasks');
    expect(pagination).toHaveTextContent('Page 1 of 2, 3 records');
    expect(within(pagination).getByRole('button', { name: /previous/i })).toBeDisabled();

    await user.click(within(pagination).getByRole('button', { name: /next/i }));
    await waitFor(() => expect(screen.getAllByTestId(/^row-/)).toHaveLength(1));
    expect(lastList(server).get('page[number]')).toBe('2');
    expect(within(pagination).getByRole('button', { name: /next/i })).toBeDisabled();
  });

  it("names its pagination by the list's heading, so two lists are two landmarks", async () => {
    renderBlock(
      <>
        <RecordList collection="tasks" routes={ROUTES} title="Open tasks" />
        <RecordList collection="tasks" routes={ROUTES} title="Done tasks" />
      </>,
    );
    await waitFor(() => expect(screen.getAllByTestId('pagination')).toHaveLength(2));
    expect(screen.getAllByRole('navigation').map((nav) => nav.getAttribute('aria-label'))).toEqual([
      'Pagination, Open tasks',
      'Pagination, Done tasks',
    ]);
  });

  it('opens the detail route on a row click and links the first cell', async () => {
    const user = userEvent.setup();
    const { navigate } = renderBlock(<RecordList collection="tasks" routes={ROUTES} />);
    const row = await screen.findByTestId('row-1');
    await user.click(within(row).getAllByRole('cell')[3] as HTMLElement);
    expect(navigate).toHaveBeenCalledWith('app.record', { collection: 'tasks', id: id(2) });
    expect(within(row).getByRole('link', { name: 'Review the access rules' })).toHaveAttribute(
      'href',
      `/app.record/tasks/${id(2)}`,
    );
  });

  it('fills a route keyed by a field from rowParams', async () => {
    const user = userEvent.setup();
    const { navigate } = renderBlock(<RecordList collection="tasks" routes={ROUTES} rowParams={{ slug: 'title' }} />);
    const row = await screen.findByTestId('row-1');
    await user.click(within(row).getAllByRole('cell')[3] as HTMLElement);
    expect(navigate).toHaveBeenCalledWith('app.record', {
      collection: 'tasks',
      id: id(2),
      slug: 'Review the access rules',
    });
  });

  it('deletes a row after the confirmation and shows a toast', async () => {
    const user = userEvent.setup();
    const { server } = renderBlock(<RecordList collection="tasks" routes={ROUTES} rowActions={['edit', 'delete']} />);
    await screen.findByTestId('data-table');
    expect(screen.getByTestId('edit-button-0')).toHaveAttribute('href', `/app.record-edit/tasks/${id(1)}`);

    await user.click(screen.getByTestId('delete-button-0'));
    await user.click(await screen.findByTestId('confirm-dialog-confirm'));

    expect((await screen.findByText('Record deleted')).closest('[role="status"]')).not.toBeNull();
    await waitFor(() => expect(screen.getAllByTestId(/^row-/)).toHaveLength(2));
    const deleted = server.requests.find((request) => request.method === 'DELETE');
    expect(deleted?.path).toBe(`/api/tasks/${id(1)}`);
    expect(deleted?.url.searchParams.has('confirmDestructive')).toBe(false);
  });

  it('asks again with the count on 409 CONFIRMATION_REQUIRED, then confirms the destructive delete', async () => {
    const user = userEvent.setup();
    const { server } = renderBlock(<RecordList collection="tasks" routes={ROUTES} rowActions={['delete']} />, {
      server: sampleServer({ cascades: { [id(1)]: 2 } }),
    });
    await screen.findByTestId('data-table');
    await user.click(screen.getByTestId('delete-button-0'));
    await user.click(await screen.findByTestId('confirm-dialog-confirm'));

    const second = await screen.findByRole('alertdialog', { name: 'Delete the related records too?' });
    expect(second).toHaveTextContent('This will permanently delete 2 records.');
    await user.click(within(second).getByRole('button', { name: /delete/i }));

    await waitFor(() => expect(screen.getAllByTestId(/^row-/)).toHaveLength(2));
    const deletes = server.requests.filter((request) => request.method === 'DELETE');
    expect(deletes.map((request) => request.url.searchParams.get('confirmDestructive'))).toEqual([null, 'true']);
  });

  it('hides New, Edit and Delete without the permissions or on a read-only collection', async () => {
    renderBlock(<RecordList collection="tasks" routes={ROUTES} rowActions={['edit', 'delete']} />, {
      permissions: {
        systemPermissions: {},
        objectPermissions: { tasks: { canCreate: false, canRead: true, canEdit: false, canDelete: false } },
        fieldPermissions: {},
      },
    });
    await screen.findByTestId('data-table');
    expect(screen.queryByTestId('new-button')).not.toBeInTheDocument();
    expect(screen.queryByTestId('edit-button-0')).not.toBeInTheDocument();
    expect(screen.queryByTestId('delete-button-0')).not.toBeInTheDocument();
  });

  it('leaves out hidden fields', async () => {
    renderBlock(<RecordList collection="tasks" routes={ROUTES} />, {
      permissions: { systemPermissions: {}, objectPermissions: {}, fieldPermissions: { tasks: { notes: 'HIDDEN' } } },
    });
    await screen.findByTestId('data-table');
    expect(screen.queryByTestId('header-notes')).not.toBeInTheDocument();
  });

  it('shows error-message with the request id and Retry, and no busy region', async () => {
    const user = userEvent.setup();
    let fail = true;
    const server = sampleServer({
      intercept: (request) =>
        fail && request.path === '/api/tasks'
          ? errorResponse(500, 'INTERNAL_ERROR', 'Internal Server Error', {}, 'req-list-500')
          : undefined,
    });
    const { container } = renderBlock(<RecordList collection="tasks" routes={ROUTES} />, { server });
    const error = await screen.findByTestId('error-message');
    expect(error).toHaveAttribute('role', 'alert');
    expect(error).toHaveTextContent('req-list-500');
    expect(container.querySelector('[aria-busy="true"]')).toBeNull();

    fail = false;
    await user.click(within(error).getByRole('button', { name: /retry/i }));
    expect(await screen.findByTestId('data-table')).toBeInTheDocument();
    expect(screen.queryByTestId('error-message')).not.toBeInTheDocument();
  });

  it('shows the busy message for a 503', async () => {
    const server = sampleServer({
      intercept: (request) =>
        request.path === '/api/tasks' ? errorResponse(503, 'QUERY_TIMEOUT', 'The query took too long') : undefined,
    });
    renderBlock(<RecordList collection="tasks" routes={ROUTES} />, { server });
    expect(await screen.findByTestId('error-message')).toHaveTextContent('The service is busy. Try again.');
    // The client retried the read three times first (HTTP client rule).
    expect(listRequests(server)).toHaveLength(4);
  });

  it('shows the access-denied page in place on 403 and the not-found page on 404', async () => {
    const forbidden = sampleServer({
      intercept: (request) =>
        request.path === '/api/tasks' ? errorResponse(403, 'FORBIDDEN', 'Access denied') : undefined,
    });
    const first = renderBlock(<RecordList collection="tasks" routes={ROUTES} />, { server: forbidden });
    expect(await screen.findByTestId('fallback-forbidden')).toBeInTheDocument();
    first.unmount();

    renderBlock(<RecordList collection="nothing" routes={ROUTES} />);
    expect(await screen.findByTestId('fallback-not-found-collection')).toBeInTheDocument();
  });

  it('sorts by defaultSort until the user sorts, and marks the header', async () => {
    const user = userEvent.setup();
    const { server } = renderBlock(<RecordList collection="tasks" routes={ROUTES} defaultSort="-title" />);
    await screen.findByTestId('data-table');
    expect(lastList(server).get('sort')).toBe('-title');
    expect(screen.getByTestId('header-title')).toHaveAttribute('aria-sort', 'descending');
    await user.click(within(screen.getByTestId('header-title')).getByRole('button'));
    await waitFor(() => expect(lastList(server).get('sort')).toBe('title'));
    await user.click(within(screen.getByTestId('header-estimate')).getByRole('button'));
    await waitFor(() => expect(lastList(server).get('sort')).toBe('estimate'));
    expect(screen.getByTestId('header-title')).toHaveAttribute('aria-sort', 'none');
  });

  it('leaves out a defaultSort on a field it cannot sort', async () => {
    const { server } = renderBlock(<RecordList collection="tasks" routes={ROUTES} defaultSort="-nothing" />);
    await screen.findByTestId('data-table');
    expect(lastList(server).has('sort')).toBe(false);
  });

  it('sends fixedFilters on every request and shows no control for them', async () => {
    const user = userEvent.setup();
    const { server } = renderBlock(
      <RecordList
        collection="tasks"
        routes={ROUTES}
        fixedFilters={[
          { field: 'done', op: 'eq', value: false },
          { field: 'title', op: 'in', value: ['Write the release notes', 'Other'] },
        ]}
      />,
    );
    await screen.findByTestId('data-table');
    expect(lastList(server).get('filter[done][eq]')).toBe('false');
    expect(lastList(server).get('filter[title][in]')).toBe('Write the release notes,Other');
    expect(screen.queryByTestId('filter-done')).not.toBeInTheDocument();
    await user.click(within(screen.getByTestId('header-title')).getByRole('button'));
    await waitFor(() => expect(lastList(server).get('sort')).toBe('title'));
    expect(listRequests(server).every((request) => request.url.searchParams.get('filter[done][eq]') === 'false')).toBe(
      true,
    );
  });

  it('keeps a fixed filter over a user filter on the same field and operator', async () => {
    const user = userEvent.setup();
    const filters: FilterSpec[] = [
      { field: 'title', control: 'text', op: 'icontains', label: 'Title' },
      { field: 'notes', control: 'text', op: 'icontains', label: 'Notes' },
    ];
    const { server } = renderBlock(
      <RecordList
        collection="tasks"
        routes={ROUTES}
        filters={filters}
        fixedFilters={[{ field: 'title', op: 'icontains', value: 'release' }]}
      />,
    );
    await user.type(await screen.findByTestId('filter-title'), 'other');
    await user.type(screen.getByTestId('filter-notes'), 'later');
    await waitFor(() => expect(lastList(server).get('filter[notes][icontains]')).toBe('later'));
    expect(lastList(server).get('filter[title][icontains]')).toBe('release');
  });

  it('says no records yet, not no match, when only a fixed filter applies', async () => {
    renderBlock(
      <RecordList collection="readings" routes={ROUTES} fixedFilters={[{ field: 'id', op: 'eq', value: 'x' }]} />,
    );
    expect(await screen.findByTestId('empty-state')).toHaveTextContent('No records yet');
  });

  it.each([
    ['an unknown operator', { field: 'done', op: 'nope', value: false }],
    ['a scalar on a list operator', { field: 'title', op: 'in', value: 'a' }],
    ['a list on a scalar operator', { field: 'title', op: 'eq', value: ['a'] }],
    ['an empty in list', { field: 'title', op: 'in', value: [] }],
    ['an in value with a comma', { field: 'title', op: 'in', value: ['a,b'] }],
  ])('requests nothing when a fixed filter has %s', async (_name, filter) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { server } = renderBlock(<RecordList collection="tasks" routes={ROUTES} fixedFilters={[filter]} />);
    expect(await screen.findByTestId('list-misconfigured')).toBeInTheDocument();
    expect(screen.queryByTestId('data-table')).not.toBeInTheDocument();
    expect(listRequests(server)).toHaveLength(0);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('requests nothing when a fixed filter uses an operator the field refuses', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const state = field('state', 'STRING', { operators: [{ name: 'eq', operand: 'string' }] });
    const server = sampleServer({
      collections: [{ schema: { ...TASKS, fields: [...TASKS.fields, state] }, records: TASK_RECORDS }],
    });
    renderBlock(
      <RecordList collection="tasks" routes={ROUTES} fixedFilters={[{ field: 'state', op: 'gt', value: 'a' }]} />,
      { server },
    );
    expect(await screen.findByTestId('list-misconfigured')).toBeInTheDocument();
    expect(listRequests(server)).toHaveLength(0);
    warn.mockRestore();
  });

  it('heads the page with title when given, and labels the table by the collection', async () => {
    renderBlock(<RecordList collection="tasks" routes={ROUTES} title="Open work" />);
    await screen.findByTestId('data-table');
    expect(screen.getByRole('heading', { level: 1, name: 'Open work' })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Tasks' })).toBeInTheDocument();
  });

  it('keeps the given column order and skips unknown names', async () => {
    renderBlock(<RecordList collection="tasks" routes={ROUTES} columns={['done', 'missing', 'createdAt']} />);
    const table = await screen.findByTestId('data-table');
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((header) => header.getAttribute('data-testid')),
    ).toEqual(['header-done', 'header-createdAt']);
    // The first column links to the record.
    expect(within(screen.getByTestId('row-0')).getByRole('link', { name: 'No' })).toBeInTheDocument();
  });

  it('› the first column is sticky', async () => {
    renderBlock(<RecordList collection="tasks" routes={ROUTES} />);
    const table = await screen.findByTestId('data-table');
    const [first, second] = within(table).getAllByRole('columnheader');
    expect(first).toHaveClass('sticky', 'left-0');
    expect(second).not.toHaveClass('sticky');
    const cell = screen.getByTestId('row-0').querySelector('td');
    expect(cell).toHaveClass('sticky', 'left-0');
  });

  it('› a table list loads no board code', async () => {
    const user = userEvent.setup();
    board.loads = 0;
    renderBlock(<RecordList collection="deals" routes={ROUTES} views />, { server: dealsServer() });
    await screen.findByTestId('row-0');
    expect(board.loads).toBe(0);
    await user.click(screen.getByTestId('mode-switcher'));
    await user.click(await screen.findByTestId('mode-kanban'));
    expect(await screen.findByTestId('kanban-board', {}, { timeout: 3000 })).toBeInTheDocument();
    expect(board.loads).toBe(1);
  });
});

it('uses generated many-string operands for filters and leaves the column unsortable', async () => {
  const tags = field('tags', 'MULTI_PICKLIST', {
    picklist: { values: [{ value: 'a,b' }] },
    operators: [
      { name: 'eq', operand: 'string-array' },
      { name: 'containsAll', operand: 'string-array' },
    ],
  });
  const server = sampleServer({
    collections: [
      {
        schema: { ...TASKS, fields: [...TASKS.fields, tags] },
        records: TASK_RECORDS.map((record) => ({ ...record, attributes: { ...record.attributes, tags: ['a,b'] } })),
      },
    ],
  });
  renderBlock(
    <RecordList
      collection="tasks"
      routes={ROUTES}
      columns={['tags']}
      filters={[{ field: 'tags', control: 'text', op: 'containsAll', label: 'Tags filter' }]}
    />,
    { server },
  );
  const header = await screen.findByTestId('header-tags');
  expect(within(header).queryByRole('button')).not.toBeInTheDocument();
  const input = screen.getByRole('textbox', { name: 'Tags filter' });
  await userEvent.type(input, '[["a,b"]');
  await waitFor(() => expect(lastList(server).get('filter[tags][containsAll]')).toBe('["a,b"]'));
  await userEvent.clear(input);
  await userEvent.type(input, 'oops');
  expect(input).toHaveAttribute('aria-invalid', 'true');
  expect(screen.getByRole('alert')).toHaveTextContent('JSON array of strings');
});

const LIMITS: ViewRenderDocumentEffectiveLimits = {
  maxBytes: 262144,
  maxNodes: 500,
  maxDepth: 32,
  maxSources: 12,
  maxActions: 64,
  maxSourceConcurrency: 4,
  maxSourcePageSize: 200,
  maxBindingSegments: 16,
  sourceTimeoutMs: 5000,
  maxActionsPerEvent: 8,
};

/** One `kn.record-list` node in an admitted view. */
function listView(props: Readonly<Record<string, unknown>>): AdmittedView {
  return {
    name: 'core.sample',
    area: 'app',
    contentHash: 'a'.repeat(64),
    definition: {
      schemaVersion: 1,
      state: {},
      sources: {},
      actions: {},
      nodes: [
        {
          kind: 'component',
          id: 'list',
          type: 'kn.record-list',
          componentVersion: '1.5.0',
          props: { collection: 'tasks', routes: ROUTES, ...props },
          slots: {},
          events: {},
        },
      ],
    },
    limits: LIMITS,
    subjectId: 'subject',
    tenantId: 'tenant',
  } as AdmittedView;
}

/** What the shell does on a realtime event: refetch the queries (spec p2/02 S2). */
const shell = { refetch: async (): Promise<void> => undefined };
function ShellInvalidation() {
  const queries = useQueryClient();
  shell.refetch = () => queries.invalidateQueries();
  return null;
}

describe('RecordList in Phase 3 (kn-dev spec p3/12 C11)', () => {
  it('$user fills a fixed filter', async () => {
    const mine = [{ field: 'owner', op: 'eq', value: { $user: 'id' } } as const];
    const signedIn = renderBlock(<RecordList collection="tasks" routes={ROUTES} fixedFilters={mine} />, {
      userId: id(101),
    });
    await screen.findByTestId('data-table');
    expect(lastList(signedIn.server).get('filter[owner][eq]')).toBe(id(101));
    expect(listRequests(signedIn.server).every((request) => request.url.searchParams.has('filter[owner][eq]'))).toBe(
      true,
    );
    signedIn.unmount();

    // Nobody signed in: an empty list that reads no record.
    const { server } = renderBlock(<RecordList collection="tasks" routes={ROUTES} fixedFilters={mine} />);
    expect(await screen.findByTestId('empty-state')).toBeInTheDocument();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(listRequests(server)).toHaveLength(0);
    expect(screen.queryByTestId('list-misconfigured')).not.toBeInTheDocument();
  });

  it('a fixed filter bound to a route parameter', async () => {
    const bound = [{ field: 'owner', op: 'eq', value: { $route: 'id' } } as const];
    const { server } = renderBlock(<RecordList collection="tasks" routes={ROUTES} fixedFilters={bound} />, {
      current: { route: 'core.modules.detail', params: { id: id(101) } },
    });
    await screen.findByTestId('data-table');
    expect(lastList(server).get('filter[owner][eq]')).toBe(id(101));
    expect(listRequests(server).every((request) => request.url.searchParams.has('filter[owner][eq]'))).toBe(true);
    expect(screen.queryByTestId('list-misconfigured')).not.toBeInTheDocument();
  });

  it.each([
    ['the route has no such parameter', { $route: 'id' }, { route: 'core.modules', params: {} }],
    ['there is no current route', { $route: 'id' }, undefined],
    ['a view resolved the binding to nothing', undefined, { route: 'core.modules', params: {} }],
  ])('a missing parameter is list-misconfigured (%s)', async (_name, value, current) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const bound = [{ field: 'owner', op: 'eq', value }];
    const { server } = renderBlock(
      <RecordList collection="tasks" routes={ROUTES} fixedFilters={bound} />,
      current === undefined ? {} : { current },
    );
    expect(await screen.findByTestId('list-misconfigured')).toBeInTheDocument();
    expect(screen.queryByTestId('data-table')).not.toBeInTheDocument();
    expect(listRequests(server)).toHaveLength(0);
    warn.mockRestore();
  });

  it('rowParams take a relationship id', async () => {
    const user = userEvent.setup();
    // A row that points at another record: `collection` and `id` filled from the row's fields.
    const { navigate } = renderBlock(
      <RecordList collection="tasks" routes={ROUTES} rowParams={{ collection: 'title', id: 'owner', who: 'owner' }} />,
    );
    const row = await screen.findByTestId('row-0');
    await user.click(within(row).getAllByRole('cell')[3] as HTMLElement);
    expect(navigate).toHaveBeenCalledWith('app.record', {
      collection: 'Write the release notes',
      id: id(101),
      who: id(101),
    });
    // An unset relationship fills nothing.
    await user.click(within(screen.getByTestId('row-2')).getAllByRole('cell')[3] as HTMLElement);
    expect(navigate).toHaveBeenLastCalledWith('app.record', expect.objectContaining({ id: '', who: '' }));
  });

  it('title is a bound message', async () => {
    const message = (key: string) => (key === 'core.approvals.waiting' ? 'Waiting on me' : undefined);
    renderBlock(
      <ViewRuntime
        view={listView({ title: { $message: 'core.approvals.waiting' } })}
        routeParams={{}}
        principalKey="tenant:one"
        message={message}
      />,
    );
    expect(await screen.findByRole('heading', { level: 1, name: 'Waiting on me' })).toBeInTheDocument();
  });

  it("a list in a view follows its collection's events", async () => {
    const releases: string[] = [];
    const hold = vi.fn((collection: string) => () => {
      releases.push(collection);
    });
    const view = listView({ fixedFilters: [{ field: 'owner', op: 'eq', value: { $user: 'id' } }] });
    const { server, unmount } = renderBlock(
      <>
        <ViewRuntime view={view} routeParams={{}} principalKey="tenant:one" />
        <ShellInvalidation />
      </>,
      { realtime: { hold }, userId: id(101) },
    );
    await screen.findByTestId('data-table');
    expect(hold).toHaveBeenCalledWith('tasks');
    // The token reached the list through the view untouched, and the list filled it.
    expect(lastList(server).get('filter[owner][eq]')).toBe(id(101));

    // The shell refetches the collection's queries on an event: the list shows the change.
    server.touch('tasks', id(1), { title: 'Changed elsewhere' });
    await act(async () => {
      await shell.refetch();
    });
    expect(await screen.findByText('Changed elsewhere')).toBeInTheDocument();

    unmount();
    expect(releases).toEqual(['tasks']);
  });
});
