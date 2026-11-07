/** Record pages as views and the slots of a host route (spec p2/34 R2, R4–R9, R11–R13, R19–R21). */
import type { ViewDefinition, ViewDefinitionComponentNode, ViewRenderDocumentEffectiveLimits } from '@kn/sdk';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { ActionButton } from './ActionButton.tsx';
import { RecordDetail } from './RecordDetail.tsx';
import { RecordForm } from './RecordForm.tsx';
import { RecordList } from './RecordList.tsx';
import { RecordPageProvider } from './record-page.tsx';
import { defaultRecordView } from './record-view.ts';
import { createFakeServer } from './testing/fakeServer.ts';
import { etagOfFixture, FIELD_TYPES, id, PEOPLE, PEOPLE_RECORDS, TASK_RECORDS, TASKS } from './testing/fixtures.ts';
import { ROUTES, sampleServer } from './testing/harness.tsx';
import { renderBlock } from './testing/render.tsx';
import { structureProblems } from './view-runtime/check.ts';
import compiled from './view-runtime/compiled.json' with { type: 'json' };
import { VIEW_COMPONENT_KEYS } from './view-runtime/registry.tsx';
import type { AdmittedView } from './view-runtime/render.ts';
import { ViewRuntime } from './view-runtime/ViewRuntime.tsx';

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

const versions = new Map((compiled as readonly { key: string; version: string }[]).map((e) => [e.key, e.version]));

function node(
  nodeId: string,
  type: string,
  props: Record<string, unknown> = {},
  slots: ViewDefinitionComponentNode['slots'] = {},
): ViewDefinitionComponentNode {
  return { kind: 'component', id: nodeId, type, componentVersion: versions.get(type) ?? '', props, slots, events: {} };
}

function admitted(nodes: ViewDefinition['nodes'], name = 'core.page'): AdmittedView {
  return {
    name,
    area: 'app',
    contentHash: 'a'.repeat(64),
    definition: { schemaVersion: 1, state: {}, sources: {}, actions: {}, nodes },
    limits: LIMITS,
    subjectId: 'subject',
    tenantId: 'tenant',
  };
}

const page = (slots: ViewDefinitionComponentNode['slots'], collection = 'tasks'): ViewDefinition['nodes'] => [
  node('record', 'kn.record-detail', { collection, id: { $route: 'id' } }, slots),
];

function host(nodes: ViewDefinition['nodes'], routeParams: Record<string, string> = { id: id(1) }): ReactNode {
  return (
    <RecordPageProvider routes={ROUTES}>
      <ViewRuntime view={admitted(nodes)} routeParams={routeParams} principalKey="tenant:one" />
    </RecordPageProvider>
  );
}

const permissions = (
  fieldPermissions: Record<string, Record<string, 'VISIBLE' | 'READ_ONLY' | 'HIDDEN'>>,
  objectPermissions = {},
) => ({ systemPermissions: {}, objectPermissions, fieldPermissions });

afterEach(() => {
  window.localStorage.clear();
});

describe('a record page view', () => {
  it('arranges the record in sections, read once for every block', async () => {
    const { server } = renderBlock(
      host(
        page({
          header: [
            node('header', 'kn.record-header', { titleFields: ['title', 'estimate'], metaFields: ['notes', 'budget'] }),
          ],
          body: [
            node(
              'main',
              'kn.record-section',
              { title: 'Main', columns: 3 },
              {
                children: [
                  node('title', 'kn.record-field', { field: 'title', label: 'What', span: 2, help: 'A short name' }),
                  node('estimate', 'kn.record-field', { field: 'estimate' }),
                ],
              },
            ),
          ],
        }),
      ),
    );
    expect(await screen.findByRole('heading', { level: 1, name: 'Write the release notes 3' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Main' })).toBeInTheDocument();
    expect(screen.getByText('A short name')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /edit what/i })).toBeInTheDocument();
    expect(screen.getByTestId('record-field-title')).toHaveClass('sm:col-span-2');
    // Edit and More actions stay beside a view's header.
    expect(screen.getByTestId('edit-button')).toHaveAttribute('href', `/app.record-edit/tasks/${id(1)}`);
    expect(screen.getByRole('button', { name: /more actions/i })).toBeInTheDocument();
    expect(screen.queryByTestId('field-values')).not.toBeInTheDocument();
    const reads = server.requests.filter(
      (request) => request.method === 'GET' && request.url.href.includes(`/tasks/${id(1)}`),
    );
    expect(reads).toHaveLength(1);
  });

  it('is the default page while its slots are empty', async () => {
    renderBlock(host(page({})));
    expect(await screen.findByTestId('field-values')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Write the release notes' })).toBeInTheDocument();
  });

  it('record_section_hides_when_empty', async () => {
    renderBlock(
      host(
        page({
          body: [
            node(
              'secret',
              'kn.record-section',
              { title: 'Secret' },
              {
                children: [node('notes', 'kn.record-field', { field: 'notes' })],
              },
            ),
            node(
              'open',
              'kn.record-section',
              { title: 'Open' },
              {
                children: [node('title', 'kn.record-field', { field: 'title' })],
              },
            ),
          ],
        }),
      ),
      { permissions: permissions({ tasks: { notes: 'HIDDEN' } }) },
    );
    expect(await screen.findByRole('heading', { name: 'Open' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Secret' })).not.toBeInTheDocument();
    expect(screen.queryByText('Cover the new list filters.', { exact: false })).not.toBeInTheDocument();
  });

  it('record_field_never_widens_access', async () => {
    const user = userEvent.setup();
    renderBlock(
      host(
        page({
          body: [
            node(
              'all',
              'kn.record-section',
              { title: 'All' },
              {
                children: [
                  node('hidden', 'kn.record-field', { field: 'notes', label: 'Shown anyway' }),
                  node('locked', 'kn.record-field', { field: 'estimate', required: true }),
                  node('narrow', 'kn.record-field', { field: 'budget', readOnly: true }),
                  node('system', 'kn.record-field', { field: 'createdAt', readOnly: false }),
                  node('checked', 'kn.record-field', { field: 'title', required: true }),
                ],
              },
            ),
          ],
        }),
      ),
      { permissions: permissions({ tasks: { notes: 'HIDDEN', estimate: 'READ_ONLY' } }) },
    );
    await screen.findByRole('heading', { name: 'All' });
    expect(screen.queryByText('Shown anyway')).not.toBeInTheDocument();
    expect(screen.queryByTestId('inline-field-estimate')).not.toBeInTheDocument();
    expect(screen.queryByTestId('inline-field-budget')).not.toBeInTheDocument();
    expect(screen.queryByTestId('inline-field-createdAt')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /edit title/i }));
    await user.clear(screen.getByRole('textbox', { name: /title/i }));
    await user.keyboard('{Enter}');
    expect(await screen.findByText(/title is required/i)).toBeInTheDocument();
  });

  it('keeps an unknown field to a local placeholder', async () => {
    renderBlock(
      host(
        page({
          body: [
            node(
              'all',
              'kn.record-section',
              { title: 'All' },
              {
                children: [
                  node('gone', 'kn.record-field', { field: 'gone' }),
                  node('title', 'kn.record-field', { field: 'title' }),
                ],
              },
            ),
          ],
        }),
      ),
    );
    expect(await screen.findByTestId('record-field-unknown')).toBeInTheDocument();
    expect(screen.getByTestId('record-field-title')).toBeInTheDocument();
  });

  it('keeps If-Match on inline edit and opens the conflict dialog on 409', async () => {
    const user = userEvent.setup();
    const { server } = renderBlock(
      host(
        page({
          body: [
            node(
              'all',
              'kn.record-section',
              {},
              { children: [node('title', 'kn.record-field', { field: 'title', label: 'What' })] },
            ),
          ],
        }),
      ),
    );
    await user.click(await screen.findByRole('button', { name: /edit what/i }));
    const input = screen.getByRole('textbox', { name: /what/i });
    await user.clear(input);
    await user.type(input, 'Renamed{Enter}');
    await waitFor(() => expect(screen.getByTestId('inline-field-title')).toHaveTextContent('Renamed'));
    expect(server.requests.find((request) => request.method === 'PATCH')?.headers.get('If-Match')).toBe(
      etagOfFixture(TASK_RECORDS, id(1)),
    );

    server.touch('tasks', id(1), { notes: 'Changed elsewhere' });
    await user.click(screen.getByRole('button', { name: /edit what/i }));
    await user.type(screen.getByRole('textbox', { name: /what/i }), ' again{Enter}');
    expect(await screen.findByTestId('record-conflict-dialog')).toBeInTheDocument();
  });

  it('keeps collapse per tenant, view and node', async () => {
    const user = userEvent.setup();
    const nodes = page({
      body: [
        node(
          'main',
          'kn.record-section',
          { title: 'Main' },
          { children: [node('title', 'kn.record-field', { field: 'title' })] },
        ),
      ],
    });
    const first = renderBlock(host(nodes));
    await user.click(await screen.findByRole('button', { name: 'Collapse Main' }));
    expect(screen.queryByTestId('record-field-title')).not.toBeVisible();
    expect(window.localStorage.getItem('kn.record-section:tenant/core.page/main')).toBe('true');
    first.unmount();

    renderBlock(host(nodes));
    expect(await screen.findByRole('button', { name: 'Expand Main' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('starts collapsed when the section says so', async () => {
    renderBlock(
      host(
        page({
          body: [
            node(
              'main',
              'kn.record-section',
              { title: 'Main', collapsed: true },
              {
                children: [node('title', 'kn.record-field', { field: 'title' })],
              },
            ),
          ],
        }),
      ),
    );
    expect(await screen.findByRole('button', { name: 'Expand Main' })).toBeInTheDocument();
  });

  it('drops empty meta values, hidden title fields, and falls back to the display value', async () => {
    renderBlock(
      host(
        page({
          header: [
            node('header', 'kn.record-header', {
              titleFields: ['notes'],
              avatarField: 'title',
              metaFields: ['budget', 'estimate', 'notes'],
            }),
          ],
        }),
        { id: id(2) },
      ),
      { permissions: permissions({ tasks: { notes: 'HIDDEN' } }) },
    );
    expect(await screen.findByRole('heading', { level: 1, name: 'Review the access rules' })).toBeInTheDocument();
    const items = within(screen.getByTestId('record-header')).getAllByRole('listitem');
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent('8');
    expect(within(screen.getByTestId('record-header')).getByRole('img')).toBeInTheDocument();
  });

  it('makes each section of the tabs slot a tab', async () => {
    const user = userEvent.setup();
    renderBlock(
      host(
        page({
          tabs: [
            node(
              'more',
              'kn.record-section',
              { title: 'More' },
              { children: [node('notes', 'kn.record-field', { field: 'notes' })] },
            ),
          ],
        }),
      ),
    );
    await user.click(await screen.findByRole('tab', { name: 'More' }));
    expect(await screen.findByTestId('record-field-notes')).toBeVisible();
    await user.click(screen.getByRole('tab', { name: 'Details' }));
    expect(await screen.findByTestId('field-values')).toBeInTheDocument();
  });

  it('shows its rail only with content', async () => {
    renderBlock(
      host(
        page({
          rail: [
            node(
              'side',
              'kn.record-section',
              { title: 'Side' },
              { children: [node('notes', 'kn.record-field', { field: 'notes' })] },
            ),
          ],
        }),
      ),
      {
        permissions: permissions({ tasks: { notes: 'HIDDEN' } }),
        // A system collection has no timeline, which would be content of its own.
        server: sampleServer({
          collections: [{ schema: { ...TASKS, systemCollection: true }, records: TASK_RECORDS }],
        }),
      },
    );
    await screen.findByTestId('field-values');
    expect(screen.getByTestId('record-rail')).not.toBeVisible();
  });
});

describe('RelatedList', () => {
  const related = (body: ViewDefinitionComponentNode) => host(page({ body: [body] }, 'people'), { id: id(101) });
  const manyTasks = () =>
    createFakeServer({
      collections: [
        {
          schema: TASKS,
          records: Array.from(
            { length: 7 },
            (_, i) => ({ ...TASK_RECORDS[0], id: id(200 + i) }) as (typeof TASK_RECORDS)[number],
          ),
        },
        {
          schema: { ...PEOPLE, relatedLists: [{ collection: 'tasks', displayName: 'Their tasks', field: 'owner' }] },
          records: PEOPLE_RECORDS,
        },
      ],
      fieldTypes: FIELD_TYPES,
    });

  it('filters on the reference field and links to the list when more rows exist', async () => {
    const { server } = renderBlock(
      related(
        node('tasks', 'kn.related-list', {
          collection: 'tasks',
          field: 'owner',
          columns: ['title'],
          limit: 2,
          sortField: 'title',
          sortDirection: 'desc',
          title: 'Theirs',
        }),
      ),
      { server: manyTasks() },
    );
    expect(await screen.findByRole('heading', { name: 'Theirs' })).toBeInTheDocument();
    expect(await screen.findAllByTestId(/^related-row-/)).toHaveLength(2);
    expect(screen.getByTestId('related-more')).toHaveAttribute('href', '/app.records/tasks');
    const read = server.requests.find(
      (request) => request.method === 'GET' && request.path === '/api/tasks' && request.url.href.includes('filter'),
    );
    const url = read?.url as URL;
    expect(url.searchParams.get('filter[owner][eq]')).toBe(id(101));
    expect(url.searchParams.get('sort')).toBe('-title');
    expect(url.searchParams.get('page[size]')).toBe('2');
  });

  it('shows no link when every row fits', async () => {
    renderBlock(related(node('tasks', 'kn.related-list', { collection: 'tasks', field: 'owner' })));
    expect(await screen.findAllByTestId(/^related-row-/)).toHaveLength(1);
    expect(screen.queryByTestId('related-more')).not.toBeInTheDocument();
  });

  it('shows a caller without read on the child nothing, and asks nothing', async () => {
    const nodes = related(node('tasks', 'kn.related-list', { collection: 'tasks', field: 'owner', title: 'Theirs' }));
    const { server } = renderBlock(nodes, {
      permissions: permissions({}, { tasks: { canCreate: false, canRead: false, canEdit: false, canDelete: false } }),
    });
    await screen.findByTestId('record-detail');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByTestId('related-list')).not.toBeInTheDocument();
    expect(server.requests.some((request) => request.path === '/api/tasks')).toBe(false);
  });

  it('shows the default page one list per relatedLists entry, five rows each', async () => {
    renderBlock(<RecordDetail collection="people" id={id(101)} routes={ROUTES} />, { server: manyTasks() });
    expect(await screen.findByRole('heading', { name: 'Their tasks' })).toBeInTheDocument();
    expect(await screen.findAllByTestId(/^related-row-/)).toHaveLength(5);
    expect(screen.getByTestId('field-values')).toBeInTheDocument();
  });
});

describe('a record form view', () => {
  const form = (slots: ViewDefinitionComponentNode['slots'], props: Record<string, unknown> = {}) => [
    node('form', 'kn.record-form', { collection: 'tasks', id: { $route: 'id' }, ...props }, slots),
  ];
  const sections = {
    sections: [
      node(
        'fill',
        'kn.record-section',
        { title: 'Fill in', columns: 1 },
        {
          children: [
            node('title', 'kn.record-control', { field: 'title', label: 'What', help: 'Keep it short' }),
            node('notes', 'kn.record-control', { field: 'notes', required: true, span: 1 }),
            node('estimate', 'kn.record-control', { field: 'estimate', readOnly: true }),
            node('secret', 'kn.record-control', { field: 'budget' }),
          ],
        },
      ),
    ],
  };

  it('edits through its controls and keeps the fields it leaves out', async () => {
    const user = userEvent.setup();
    const { server, navigate } = renderBlock(host(form(sections)), {
      permissions: permissions({ tasks: { budget: 'HIDDEN' } }),
    });
    expect(await screen.findByRole('heading', { name: 'Fill in' })).toBeInTheDocument();
    expect(screen.getByText('Keep it short')).toBeInTheDocument();
    expect(screen.queryByLabelText(/budget/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument();
    expect(screen.getByTestId('record-control-estimate')).toHaveTextContent('3');
    await user.clear(screen.getByLabelText(/what/i));
    await user.type(screen.getByLabelText(/what/i), 'Edited');
    await user.click(screen.getByTestId('save-button'));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith(ROUTES.detail, { collection: 'tasks', id: id(1) }));
    expect(server.requests.find((request) => request.method === 'PATCH')?.body).toEqual({
      data: { type: 'tasks', id: id(1), attributes: { title: 'Edited' } },
    });
  });

  it('creates when the route has no id, with a view required check', async () => {
    const user = userEvent.setup();
    const { server } = renderBlock(host(form(sections), {}));
    await user.type(await screen.findByLabelText(/what/i), 'New one');
    expect(screen.queryByTestId('record-control-estimate')).not.toBeInTheDocument();
    await user.click(screen.getByTestId('save-button'));
    expect(await screen.findAllByText(/notes is required/i)).not.toHaveLength(0);
    expect(server.requests.some((request) => request.method === 'POST')).toBe(false);
    await user.type(screen.getByLabelText(/notes/i), 'Why');
    await user.click(screen.getByTestId('save-button'));
    await waitFor(() => expect(server.requests.some((request) => request.method === 'POST')).toBe(true));
  });

  it('is the flat form while its slot is empty', async () => {
    renderBlock(host(form({})));
    expect(await screen.findByTestId('field-title')).toBeInTheDocument();
    expect(screen.getByTestId('field-notes')).toBeInTheDocument();
  });
});

describe('the slots of a host route', () => {
  it('adds More actions after the route record actions, by route name', async () => {
    const user = userEvent.setup();
    const { navigate } = renderBlock(
      <RecordPageProvider
        routes={ROUTES}
        slotActions={[
          { key: 'a', label: 'First', route: 'app.a', params: { id: id(1) } },
          { key: 'b', label: 'Second', route: 'app.b' },
          { key: 'c', label: 'Unknown component' },
        ]}
      >
        <RecordDetail collection="tasks" id={id(1)} />
      </RecordPageProvider>,
    );
    await user.click(await screen.findByRole('button', { name: /more actions/i }));
    const items = await screen.findAllByRole('menuitem');
    expect(items.map((item) => item.textContent)).toEqual(['Delete', 'First', 'Second', 'Unknown component']);
    expect(items[3]).toHaveAttribute('aria-disabled', 'true');
    await user.click(screen.getByRole('menuitem', { name: 'First' }));
    expect(navigate).toHaveBeenCalledWith('app.a', { id: id(1) });
  });

  it('adds tabs after the view own tabs and reports a change', async () => {
    const user = userEvent.setup();
    const chosen: string[] = [];
    renderBlock(
      <RecordPageProvider
        routes={ROUTES}
        tabs={[{ name: 'extra', label: 'Extra', content: 'Extra content' }]}
        onTabChange={(name) => chosen.push(name)}
      >
        <ViewRuntime
          view={admitted(
            page({
              tabs: [
                node(
                  'own',
                  'kn.record-section',
                  { title: 'Own' },
                  { children: [node('t', 'kn.record-field', { field: 'title' })] },
                ),
              ],
            }),
          )}
          routeParams={{ id: id(1) }}
          principalKey="tenant:one"
        />
      </RecordPageProvider>,
    );
    await screen.findByRole('tab', { name: 'Own' });
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Details', 'Own', 'Extra']);
    await user.click(screen.getByRole('tab', { name: 'Extra' }));
    expect(chosen.at(-1)).toBe('extra');
    expect(await screen.findByText('Extra content')).toBeVisible();
  });

  it('opens the tab of the deep link', async () => {
    renderBlock(
      <RecordPageProvider
        routes={ROUTES}
        tab="extra"
        tabs={[{ name: 'extra', label: 'Extra', content: 'Extra content' }]}
      >
        <RecordDetail collection="tasks" id={id(1)} />
      </RecordPageProvider>,
    );
    expect(await screen.findByText('Extra content')).toBeVisible();
  });

  it('shows no tab list without tabs', async () => {
    renderBlock(<RecordDetail collection="tasks" id={id(1)} routes={ROUTES} />);
    await screen.findByTestId('field-values');
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
  });

  it('stacks rail items beside the record', async () => {
    renderBlock(
      <RecordPageProvider routes={ROUTES} rail={<ActionButton label="Open" route="app.a" />}>
        <RecordDetail collection="tasks" id={id(1)} />
      </RecordPageProvider>,
    );
    await screen.findByTestId('field-values');
    expect(within(screen.getByTestId('record-rail')).getByRole('link', { name: 'Open' })).toBeVisible();
  });

  it('puts toolbar items in the list toolbar', async () => {
    renderBlock(
      <RecordPageProvider toolbar={<ActionButton label="Import" route="app.import" />}>
        <RecordList collection="readings" routes={ROUTES} />
      </RecordPageProvider>,
    );
    expect(
      within(await screen.findByRole('group', { name: /filters/i })).getByRole('link', { name: 'Import' }),
    ).toBeInTheDocument();
  });

  it('renders form sections after the fields', async () => {
    renderBlock(
      <RecordPageProvider routes={ROUTES} sections={<p>After the fields</p>}>
        <RecordForm collection="tasks" />
      </RecordPageProvider>,
    );
    const fields = await screen.findByTestId('form-fields');
    const after = screen.getByText('After the fields');
    expect(fields.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('gives a slot view no slots, so it cannot nest itself', async () => {
    renderBlock(
      <RecordPageProvider
        routes={ROUTES}
        tab="extra"
        tabs={[{ name: 'extra', label: 'Extra', content: <RecordDetail collection="people" id={id(101)} /> }]}
      >
        <RecordDetail collection="tasks" id={id(1)} />
      </RecordPageProvider>,
    );
    expect(await screen.findByRole('heading', { level: 1, name: 'Sam Rivera' })).toBeInTheDocument();
    expect(screen.getAllByRole('tablist')).toHaveLength(1);
  });

  it('renders the action button as a route link', async () => {
    renderBlock(<ActionButton label="Go" icon="link" route="app.go" params={{ id: 'x' }} />);
    expect(screen.getByRole('link', { name: 'Go' })).toHaveAttribute('href', '/app.go/x');
  });
});

describe('defaultRecordView', () => {
  const schema = { ...TASKS, relatedLists: [{ collection: 'people', field: 'manager' }] };

  it('is a valid definition of compiled components, audit fields last', () => {
    const definition = defaultRecordView(schema);
    expect(structureProblems(definition)).toEqual([]);
    const root = definition.nodes[0] as ViewDefinitionComponentNode;
    expect(root.type).toBe('kn.record-detail');
    expect(root.props).toEqual({ collection: 'tasks', id: { $route: 'id' } });
    const walk = (nodes: ViewDefinition['nodes']): string[] =>
      nodes.flatMap((item) => {
        const component = item as ViewDefinitionComponentNode;
        return [component.type, ...Object.values(component.slots).flatMap(walk)];
      });
    expect(walk(definition.nodes).every((key) => VIEW_COMPONENT_KEYS.includes(key))).toBe(true);
    const body = root.slots.body as ViewDefinitionComponentNode[];
    const fields = (body[0]?.slots.children ?? []) as ViewDefinitionComponentNode[];
    expect(fields.map((field) => field.props.field).slice(0, 2)).toEqual(['title', 'notes']);
    expect(fields.at(-1)?.props.field).toBe('updatedBy');
    expect(body.at(-1)?.props).toEqual({ collection: 'people', field: 'manager' });
  });

  it('renders the record', async () => {
    renderBlock(host(defaultRecordView(TASKS).nodes));
    expect(await screen.findByRole('heading', { level: 1, name: 'Write the release notes' })).toBeInTheDocument();
    expect(await screen.findByTestId('record-field-title')).toBeInTheDocument();
  });
});
