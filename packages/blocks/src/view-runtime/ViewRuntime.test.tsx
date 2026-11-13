/** The view runtime's required tests (spec p2/29 §6), on the real client over a scripted fetch. */

import { readFile } from 'node:fs/promises';
import type { FormulaEngine } from '@kn/formula';
import {
  type ApiClient,
  createApiClient,
  JSON_API,
  type ViewDefinition,
  type ViewDefinitionComponentNode,
  type ViewDefinitionNode,
  type ViewRenderDocumentEffectiveLimits,
} from '@kn/sdk';
import { useApi } from '@kn/sdk/react';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactNode, useLayoutEffect, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { createEngine, effectiveLimits } from '../../../formula/src/engine.ts';
import { loadTransport } from '../../../formula/src/transport.ts';
import type { FakeServer } from '../testing/fakeServer.ts';
import { sampleServer } from '../testing/harness.tsx';
import { renderBlock } from '../testing/render.tsx';
import { structureProblems } from './check.ts';
import type { ViewAdapters } from './controller.ts';
import { createFlowAdapter } from './flow.ts';
import { createViewRegistry, VIEW_COMPONENT_KEYS, type ViewRegistryEntry } from './registry.tsx';
import { type AdmittedView, admittedView, readView, viewRenderProblems } from './render.ts';
import { createViewState } from './state.ts';
import { applyViewUpgrade, previewViewUpgrade, type ViewUpgrader } from './upgrade.ts';
import { ViewRuntime, type ViewRuntimeProps } from './ViewRuntime.tsx';
import { deepFreeze } from './values.ts';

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

const HASH = 'a'.repeat(64);

function view(definition: Partial<ViewDefinition>, over: Partial<AdmittedView> = {}): AdmittedView {
  return {
    name: 'core.sample',
    area: 'app',
    contentHash: HASH,
    definition: { schemaVersion: 1, state: {}, sources: {}, actions: {}, nodes: [], ...definition },
    limits: LIMITS,
    subjectId: 'subject',
    tenantId: 'tenant',
    ...over,
  };
}

const text = (id: string, value: unknown): ViewDefinitionNode => ({ kind: 'text', id, value }) as ViewDefinitionNode;

function component(
  id: string,
  type: string,
  over: Partial<ViewDefinitionComponentNode> = {},
): ViewDefinitionComponentNode {
  return { kind: 'component', id, type, componentVersion: '1.0.0', props: {}, slots: {}, events: {}, ...over };
}

const section = (
  id: string,
  children: readonly ViewDefinitionNode[],
  over: Partial<ViewDefinitionComponentNode> = {},
) => component(id, 'kn.section', { slots: { children: [...children] }, ...over });

const button = (id: string, label: string, actions: readonly string[]) =>
  component(id, 'kn.button', { slots: { children: [text(`${id}Label`, label)] }, events: { click: [...actions] } });

const name = (source: string) => ({ $source: source, path: ['data', 0, 'attributes', 'name'] });

interface Call {
  readonly url: URL;
  readonly method: string;
  readonly body: unknown;
  readonly signal: AbortSignal | null;
  answer(rows: readonly Readonly<Record<string, unknown>>[]): void;
  fail(status: number): void;
}

/** A client whose every request waits for the test; an abort leaves it pending, so a late answer can land. */
function scripted(): { readonly server: FakeServer; readonly calls: Call[] } {
  const calls: Call[] = [];
  const respond = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': JSON_API } });
  const fetchFake: typeof fetch = (input, init) =>
    new Promise((resolve) => {
      calls.push({
        url: new URL(String(input)),
        method: init?.method ?? 'GET',
        body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
        signal: init?.signal ?? null,
        answer: (rows) =>
          resolve(
            respond(200, {
              jsonapi: { version: '1.1' },
              data: rows.map((attributes, index) => ({ type: 'tasks', id: `row-${index}`, attributes })),
              meta: { page: { number: 1, size: 20, total: rows.length } },
              links: {},
            }),
          ),
        fail: (status) =>
          resolve(
            respond(status, {
              errors: [{ status: String(status), code: 'REFUSED', title: 'Refused', detail: 'secret' }],
            }),
          ),
      });
    });
  const client: ApiClient = createApiClient({
    slug: 'example',
    origin: 'https://example.test',
    timeoutMs: () => 30_000,
    fetch: fetchFake,
    sleep: () => Promise.resolve(),
  });
  return { server: { ...sampleServer(), client }, calls };
}

const settled = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

function mount(
  subject: AdmittedView,
  server: FakeServer,
  over: Partial<ViewRuntimeProps> = {},
): ReturnType<typeof renderBlock> {
  return renderBlock(<ViewRuntime view={subject} routeParams={{}} principalKey="tenant:one" {...over} />, { server });
}

interface SwitcherProps {
  readonly subject: AdmittedView;
  readonly bind: (set: (next: string) => void) => void;
  readonly onCommit?: () => void;
}

/** A host whose route parameter `id` a test changes mid-flight. */
function RouteSwitcher({ subject, bind }: SwitcherProps): ReactNode {
  const [id, set] = useState('first');
  bind(set);
  return <ViewRuntime view={subject} routeParams={{ id }} principalKey="tenant:one" />;
}

/** Runs in the commit itself: what `onCommit` reads is what the next paint would show. */
function CommitProbe({ onCommit }: { readonly onCommit: () => void }): ReactNode {
  useLayoutEffect(() => {
    onCommit();
  });
  return null;
}

/** A host whose principal a test changes mid-flight. */
function PrincipalSwitcher({ subject, bind, onCommit }: SwitcherProps): ReactNode {
  const [principal, set] = useState('tenant:one');
  bind(set);
  return (
    <>
      <ViewRuntime view={subject} routeParams={{}} principalKey={principal} />
      {onCommit === undefined ? null : <CommitProbe key={principal} onCommit={onCommit} />}
    </>
  );
}

const fault = { active: true };

function Faulty(): ReactNode {
  if (fault.active) {
    throw new Error('record value: private');
  }
  return <span>recovered</span>;
}

function SetupCode(): ReactNode {
  return <span>setup code</span>;
}

/** The real shipped WASM under a test's budget. `@kn/formula`'s Node entry reads a file URL jsdom replaces. */
async function formulaEngine(maxEvaluationSteps: number): Promise<FormulaEngine> {
  const bytes = await readFile('packages/formula/wasm/core_formula_wasm_bg.wasm');
  const transport = await loadTransport(new Uint8Array(bytes));
  return createEngine(transport, effectiveLimits({ limits: { maxEvaluationSteps } })) as unknown as FormulaEngine;
}

describe('sources', () => {
  it('view_sources_generation_cancellation', async () => {
    const { server, calls } = scripted();
    mount(
      view({
        state: { status: { schema: { type: 'string', maxLength: 16 }, default: 'open' } },
        sources: {
          rows: {
            kind: 'query',
            collection: 'tasks',
            select: ['name'],
            pageSize: 5,
            filter: { status: { eq: { $state: 'status' } } },
          },
        },
        actions: { close: { kind: 'setState', name: 'status', value: 'closed' } },
        nodes: [text('value', name('rows')), button('change', 'Change', ['close'])],
      }),
      server,
    );
    await settled();
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url.searchParams.get('filter[status][eq]')).toBe('open');
    expect(calls[0]?.url.searchParams.get('page[size]')).toBe('5');
    expect(calls[0]?.url.searchParams.get('fields[tasks]')).toBe('name');
    expect(screen.getByTestId('view-node-value-loading')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Change' }));
    await settled();
    expect(calls[0]?.signal?.aborted).toBe(true);
    expect(calls).toHaveLength(2);
    expect(calls[1]?.url.searchParams.get('filter[status][eq]')).toBe('closed');

    calls[1]?.answer([{ name: 'current' }]);
    await settled();
    expect(screen.getByTestId('view-node-value')).toHaveTextContent('current');
    // The obsolete read lands last and overwrites nothing.
    calls[0]?.answer([{ name: 'obsolete' }]);
    await settled();
    expect(screen.getByTestId('view-node-value')).toHaveTextContent('current');
  });

  it('reads one canonical input once, and holds to the concurrency limit', async () => {
    const { server, calls } = scripted();
    const query = (collection: string) => ({ kind: 'query' as const, collection, select: ['name'], pageSize: 1 });
    mount(
      view(
        {
          sources: { a: query('tasks'), b: query('tasks'), c: query('people') },
          nodes: [text('one', name('a')), text('two', name('b')), text('three', name('c'))],
        },
        { limits: { ...LIMITS, maxSourceConcurrency: 1 } },
      ),
      server,
    );
    await settled();
    expect(calls).toHaveLength(1);
    calls[0]?.answer([{ name: 'shared' }]);
    await settled();
    expect(screen.getByTestId('view-node-one')).toHaveTextContent('shared');
    expect(screen.getByTestId('view-node-two')).toHaveTextContent('shared');
    expect(calls).toHaveLength(2);
    expect(calls[1]?.url.pathname).toBe('/example/api/people');
  });

  it('an unavailable prerequisite never widens a query', async () => {
    const { server, calls } = scripted();
    mount(
      view({
        sources: {
          rows: {
            kind: 'query',
            collection: 'tasks',
            select: ['name'],
            pageSize: 1,
            filter: { owner: { eq: { $route: 'owner' } } },
          },
        },
        nodes: [text('value', name('rows'))],
      }),
      server,
    );
    await settled();
    expect(calls).toHaveLength(0);
    expect(screen.getByTestId('view-node-value')).toHaveTextContent('');
  });

  it('refuses a page longer than the source asked for', async () => {
    const { server, calls } = scripted();
    mount(
      view({
        sources: { rows: { kind: 'query', collection: 'tasks', select: ['name'], pageSize: 1 } },
        nodes: [text('value', name('rows'))],
      }),
      server,
    );
    await settled();
    calls[0]?.answer([{ name: 'a' }, { name: 'b' }]);
    await settled();
    expect(screen.getByTestId('view-node-value-error')).toBeInTheDocument();
    expect(screen.queryByText('a')).not.toBeInTheDocument();
  });

  it('a route change cancels and re-reads', async () => {
    const { server, calls } = scripted();
    const subject = view({
      sources: { one: { kind: 'record', collection: 'tasks', id: { $route: 'id' }, select: ['name'] } },
      nodes: [text('value', { $source: 'one', path: ['data', 'id'] })],
    });
    let setId: (id: string) => void = () => {};
    renderBlock(<RouteSwitcher subject={subject} bind={(set) => (setId = set)} />, { server });
    await settled();
    expect(calls[0]?.url.pathname).toBe('/example/api/tasks/first');
    act(() => setId('second'));
    await settled();
    expect(calls[0]?.signal?.aborted).toBe(true);
    expect(calls[1]?.url.pathname).toBe('/example/api/tasks/second');
  });
});

describe('visibility', () => {
  it('view_visibility_starts_no_hidden_sources', async () => {
    const { server, calls } = scripted();
    mount(
      view({
        state: { open: { schema: { type: 'boolean' }, default: false } },
        sources: { rows: { kind: 'query', collection: 'tasks', select: ['name'], pageSize: 1 } },
        actions: {
          show: { kind: 'setState', name: 'open', value: true },
          hide: { kind: 'setState', name: 'open', value: false },
        },
        nodes: [
          section('details', [text('value', name('rows'))], { visible: { $state: 'open' } }),
          button('showIt', 'Show', ['show']),
          button('hideIt', 'Hide', ['hide']),
        ],
      }),
      server,
    );
    await settled();
    expect(calls).toHaveLength(0);
    expect(screen.queryByTestId('view-node-details')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Show' }));
    await settled();
    expect(calls).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Hide' }));
    await settled();
    expect(calls[0]?.signal?.aborted).toBe(true);
    calls[0]?.answer([{ name: 'late' }]);
    await settled();
    expect(screen.queryByText('late')).not.toBeInTheDocument();
  });

  it('mounts only on strict true: a truthy value hides', async () => {
    const { server } = scripted();
    mount(
      view({
        state: {
          text: { schema: { type: 'string', maxLength: 4 }, default: 'true' },
          none: { schema: { type: ['boolean', 'null'] }, default: null },
        },
        nodes: [
          text('fromText', 'hidden'),
          section('a', [], { visible: { $state: 'text' } }),
          section('b', [], { visible: { $state: 'none' } }),
          section('c', [], { visible: { $route: 'absent' } }),
        ],
      }),
      server,
    );
    await settled();
    for (const id of ['a', 'b', 'c']) {
      expect(screen.queryByTestId(`view-node-${id}`)).not.toBeInTheDocument();
    }
  });
});

describe('state', () => {
  it('view_state_frozen_schema_atomic_replace', async () => {
    const entries = {
      selected: {
        schema: {
          type: 'object',
          properties: { key: { type: 'string', maxLength: 4 } },
          required: ['key'],
          additionalProperties: false,
        },
        default: { key: 'a' },
      },
    } as unknown as ViewDefinition['state'];
    const state = createViewState(entries);
    const before = state.values();
    expect(Object.isFrozen(before)).toBe(true);
    expect(Object.isFrozen(before.selected)).toBe(true);
    expect(() => {
      (before.selected as { key: string }).key = 'b';
    }).toThrow(TypeError);
    expect(Object.isFrozen(state.schemaOf('selected'))).toBe(true);

    // Whole values only: no merge, no widening, no coercion, and no fallback to the default.
    expect(state.replace('selected', { key: 'toolong' })).toBe(false);
    expect(state.replace('selected', { key: 'b', extra: true })).toBe(false);
    expect(state.replace('selected', {})).toBe(false);
    expect(state.replace('unknown', { key: 'b' })).toBe(false);
    expect(state.values()).toBe(before);

    const assigned = { key: 'b' };
    expect(state.replace('selected', assigned)).toBe(true);
    assigned.key = 'c';
    expect(state.values().selected).toEqual({ key: 'b' });
    expect(before.selected).toEqual({ key: 'a' });

    // A failed setState keeps the value and the sources, and shows a safe local diagnostic.
    const { server, calls } = scripted();
    mount(
      view({
        state: { count: { schema: { type: 'integer', minimum: 0, maximum: 9 }, default: 1 } },
        sources: {
          rows: {
            kind: 'query',
            collection: 'tasks',
            select: ['name'],
            pageSize: 1,
            filter: { rank: { eq: { $state: 'count' } } },
          },
          text: { kind: 'query', collection: 'people', select: ['name'], pageSize: 1 },
        },
        actions: { bad: { kind: 'setState', name: 'count', value: name('text') } },
        nodes: [text('shown', { $state: 'count' }), text('rowsValue', name('rows')), button('go', 'Go', ['bad'])],
      }),
      server,
    );
    await settled();
    expect(calls).toHaveLength(2);
    calls[0]?.answer([{ name: 'row' }]);
    calls[1]?.answer([{ name: 'not a number' }]);
    await settled();
    fireEvent.click(screen.getByRole('button', { name: 'Go' }));
    await settled();
    const notice = screen.getByTestId('view-node-go-error');
    expect(notice.closest('[data-code]')).toHaveAttribute('data-code', 'VIEW_STATE_INVALID');
    expect(screen.getByTestId('view-node-shown')).toHaveTextContent('1');
    expect(calls).toHaveLength(2);
  });
});

describe('control reads', () => {
  it('view_control_reads_dependency_order', async () => {
    const { server, calls } = scripted();
    mount(
      view({
        sources: {
          second: {
            kind: 'query',
            collection: 'tasks',
            select: ['enabled'],
            pageSize: 1,
            activation: 'control',
            filter: { owner: { eq: name('first') } },
          },
          first: { kind: 'query', collection: 'people', select: ['name'], pageSize: 1, activation: 'control' },
          rows: { kind: 'query', collection: 'venues', select: ['name'], pageSize: 1 },
        },
        nodes: [
          section('guarded', [text('value', name('rows'))], {
            visible: { $source: 'second', path: ['data', 0, 'attributes', 'enabled'] },
          }),
        ],
      }),
      server,
    );
    await settled();
    // Control reads start without a consumer, each after its input; the hidden consumer waits.
    expect(calls.map((call) => call.url.pathname)).toEqual(['/example/api/people']);
    expect(screen.getByTestId('view-node-guarded-loading')).toBeInTheDocument();
    calls[0]?.answer([{ name: 'ada' }]);
    await settled();
    expect(calls.map((call) => call.url.pathname)).toEqual(['/example/api/people', '/example/api/tasks']);
    expect(calls[1]?.url.searchParams.get('filter[owner][eq]')).toBe('ada');
    calls[1]?.answer([{ enabled: true }]);
    await settled();
    expect(calls[2]?.url.pathname).toBe('/example/api/venues');
  });

  it('a failed control shows a view-level diagnostic and the guard stays hidden', async () => {
    const { server, calls } = scripted();
    mount(
      view({
        sources: {
          gate: { kind: 'query', collection: 'tasks', select: ['enabled'], pageSize: 1, activation: 'control' },
        },
        nodes: [section('guarded', [], { visible: { $source: 'gate', path: ['data', 0, 'attributes', 'enabled'] } })],
      }),
      server,
    );
    await settled();
    calls[0]?.fail(403);
    await settled();
    const notice = screen.getByTestId('view-control-gate-error');
    expect(notice).not.toHaveTextContent('secret');
    expect(screen.queryByTestId('view-node-guarded')).not.toBeInTheDocument();
    fireEvent.click(within(notice).getByRole('button', { name: 'Retry' }));
    await settled();
    expect(calls).toHaveLength(2);
    calls[1]?.answer([{ enabled: true }]);
    await settled();
    expect(screen.queryByTestId('view-control-gate-error')).not.toBeInTheDocument();
    expect(screen.getByTestId('view-node-guarded')).toBeInTheDocument();
  });

  it('view_source_visibility_cycle_rejected', () => {
    const query = (over: object) => ({ kind: 'query', collection: 'tasks', select: ['name'], pageSize: 1, ...over });
    const nameOf = (source: string) => ({ name: { eq: name(source) } });
    expect(
      structureProblems({
        schemaVersion: 1,
        state: {},
        actions: {},
        nodes: [],
        sources: { a: query({ filter: nameOf('b') }), b: query({ filter: nameOf('a') }) },
      }),
    ).toContainEqual({ code: 'VIEW_SOURCE_CYCLE', pointer: '/sources' });
    expect(
      structureProblems({
        schemaVersion: 1,
        state: {},
        actions: {},
        nodes: [],
        sources: { a: query({ filter: nameOf('a') }) },
      }),
    ).toContainEqual({ code: 'VIEW_SOURCE_CYCLE', pointer: '/sources' });
    const consumerGuard = {
      schemaVersion: 1,
      state: {},
      actions: {},
      sources: { rows: query({}) },
      nodes: [{ kind: 'text', id: 'a', value: 'x', visible: { $source: 'rows', path: ['data'] } }],
    };
    expect(structureProblems(consumerGuard)).toContainEqual({
      code: 'VIEW_VISIBILITY_SOURCE_MODE',
      pointer: '/nodes/0/visible',
    });
    // Through a formula input too, and a rendered prop is no cycle.
    expect(
      structureProblems({
        ...consumerGuard,
        nodes: [
          {
            kind: 'text',
            id: 'a',
            value: name('rows'),
            visible: { $formula: 'x = 1', inputs: { x: { $source: 'rows', path: ['data'] } } },
          },
        ],
      }),
    ).toContainEqual({ code: 'VIEW_VISIBILITY_SOURCE_MODE', pointer: '/nodes/0/visible' });
    expect(structureProblems({ ...consumerGuard, nodes: [{ kind: 'text', id: 'a', value: name('rows') }] })).toEqual(
      [],
    );
    // Such a document never reaches the renderer.
    const document = {
      data: {
        type: 'view-renders',
        id: 'core.sample',
        attributes: {
          contractVersion: 1,
          viewVersion: 1,
          area: 'app',
          contentHash: HASH,
          definition: consumerGuard,
        },
        meta: {
          viewStamp: {
            subjectId: 's',
            tenantId: 't',
            authzRevision: '0',
            catalogGeneration: '1',
            limitGeneration: '1',
            globalGeneration: '9223372036854775807',
          },
          effectiveLimits: LIMITS,
        },
      },
    };
    expect(admittedView(document, 'core.sample')).toBeNull();
    const valid = structuredClone(document);
    Object.assign(valid.data.attributes.definition, { nodes: [], sources: {} });
    expect(viewRenderProblems(valid, 'core.sample')).toEqual([]);
    expect(admittedView(valid, 'core.sample')?.area).toBe('app');
    const overflow = structuredClone(valid);
    overflow.data.meta.viewStamp.globalGeneration = '9223372036854775808';
    expect(admittedView(overflow, 'core.sample')).toBeNull();
  });
});

describe('faults', () => {
  it('view_error_boundary_preserves_siblings', async () => {
    const { server } = scripted();
    fault.active = true;
    const silent = vi.spyOn(console, 'error').mockImplementation(() => {});
    const entry: ViewRegistryEntry = {
      key: 'test.fault',
      version: '1.0.0',
      bundle: null,
      props: { type: 'object', properties: {}, additionalProperties: false },
      slots: [],
      events: [],
      Component: Faulty,
    };
    mount(
      view({
        state: { n: { schema: { type: 'integer', minimum: 0, maximum: 9 }, default: 3 } },
        actions: { up: { kind: 'setState', name: 'n', value: 4 } },
        nodes: [
          component('bad', 'test.fault'),
          text('sibling', 'still here'),
          text('count', { $state: 'n' }),
          component('badTitle', 'kn.section', { props: { title: { $state: 'n' } } }),
          button('go', 'Go', ['up']),
        ],
      }),
      server,
      { registry: createViewRegistry([entry]) },
    );
    await settled();
    const notice = screen.getByTestId('view-node-bad-error');
    expect(notice).not.toHaveTextContent('private');
    expect(screen.getByTestId('view-node-sibling')).toHaveTextContent('still here');
    // A bound value of the wrong type is a node-local error too.
    expect(screen.getByTestId('view-node-badTitle-error')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Go' }));
    await settled();
    expect(screen.getByTestId('view-node-count')).toHaveTextContent('4');
    fault.active = false;
    fireEvent.click(within(notice).getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(screen.getByText('recovered')).toBeInTheDocument());
    silent.mockRestore();
  });

  it('view_unknown_major_visible_placeholder', async () => {
    const { server, calls } = scripted();
    const setupBlock: ViewRegistryEntry = {
      key: 'core.setup-block',
      version: '1.0.0',
      bundle: 'setup',
      props: { type: 'object', properties: {}, additionalProperties: false },
      slots: [],
      events: [],
      Component: SetupCode,
    };
    const subject = view({
      sources: { rows: { kind: 'query', collection: 'tasks', select: ['name'], pageSize: 1 } },
      nodes: [
        section('nextMajor', [text('inside', 'inside')], {
          componentVersion: '2.0.0',
          props: { title: name('rows') },
        }),
        component('gone', 'kn.removed-component'),
        component('setupOnly', 'core.setup-block'),
        text('sibling', 'still here'),
      ],
    });
    const registry = createViewRegistry([setupBlock]);
    const { unmount } = mount(subject, server, { registry });
    await settled();
    for (const id of ['nextMajor', 'gone', 'setupOnly']) {
      expect(screen.getByTestId(`view-node-${id}-unsupported`)).toBeVisible();
    }
    expect(screen.queryByTestId('view-node-inside')).not.toBeInTheDocument();
    expect(screen.queryByText('setup code')).not.toBeInTheDocument();
    expect(screen.getByTestId('view-node-sibling')).toHaveTextContent('still here');
    expect(calls).toHaveLength(0);
    unmount();
    mount(subject, server, { registry, setupRoute: true });
    await settled();
    expect(screen.getByText('setup code')).toBeInTheDocument();
  });

  it('every compiled key has an implementation, and no other key resolves', () => {
    const registry = createViewRegistry();
    expect([...registry.keys()].sort()).toEqual([...VIEW_COMPONENT_KEYS].sort());
    expect([...registry.keys()].sort()).toEqual(
      [
        'kn.action-button',
        'kn.button',
        'kn.favorite-toggle',
        'kn.grid',
        'kn.menu-tree',
        'kn.module-route-button',
        'kn.page',
        'kn.page-header',
        'kn.record-control',
        'kn.record-detail',
        'kn.record-field',
        'kn.record-form',
        'kn.record-header',
        'kn.record-list',
        'kn.record-section',
        'kn.related-list',
        'kn.section',
        'kn.stack',
        'kn.table',
        'kn.table-body',
        'kn.table-cell',
        'kn.table-head',
        'kn.table-header-cell',
        'kn.table-row',
      ].sort(),
    );
  });
});

describe('formula', () => {
  const environment = () => ({ now: '2026-11-03T00:30:00.123Z', tz: 'UTC' });

  it('view_formula_budget_conformance', async () => {
    const { server } = scripted();
    const engine = await formulaEngine(30);
    const load = vi.fn(async () => engine);
    const heavy = Array.from({ length: 40 }, () => 'n').join(' + ');
    mount(
      view({
        state: {
          flag: { schema: { type: 'boolean' }, default: true },
          n: { schema: { type: 'integer', minimum: 0, maximum: 9 }, default: 1 },
          money: {
            schema: { type: 'string', maxLength: 40, 'x-kn-formula-type': 'NUMBER' },
            default: '9007199254740993',
          },
        },
        nodes: [
          text('constant', { $formula: '1 + 2' }),
          section('within', [], { visible: { $formula: 'show = true', inputs: { show: { $state: 'flag' } } } }),
          text('exact', { $formula: 'money + 1', inputs: { money: { $state: 'money' } } }),
          section('overBudget', [], { visible: { $formula: `${heavy} > 0`, inputs: { n: { $state: 'n' } } } }),
          text('overBudgetText', { $formula: heavy, inputs: { n: { $state: 'n' } } }),
          section('noBoolean', [], { visible: { $formula: '1 + 1' } }),
          section('missingInput', [], { visible: { $formula: 'x = 1', inputs: { x: { $route: 'absent' } } } }),
          text('sibling', 'still here'),
        ],
      }),
      server,
      { loadFormula: load, formulaEnvironment: environment },
    );
    await waitFor(() => expect(screen.getByTestId('view-node-constant')).toHaveTextContent('3'));
    expect(load).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('view-node-within')).toBeInTheDocument();
    // Exact decimals never pass through a JavaScript number.
    expect(screen.getByTestId('view-node-exact')).toHaveTextContent('9007199254740994');
    // Over the shared budget: a local failure, hidden, and nothing else moves.
    expect(screen.queryByTestId('view-node-overBudget')).not.toBeInTheDocument();
    expect(screen.getByTestId('view-node-overBudget-error')).not.toBeVisible();
    expect(screen.getByTestId('view-node-overBudgetText-error')).toBeInTheDocument();
    // Only strict true shows; a missing input cannot become present through a formula.
    expect(screen.queryByTestId('view-node-noBoolean')).not.toBeInTheDocument();
    expect(screen.queryByTestId('view-node-missingInput')).not.toBeInTheDocument();
    expect(screen.getByTestId('view-node-sibling')).toHaveTextContent('still here');
    engine.dispose();
  });

  it('a view without a formula never loads the engine', async () => {
    const { server } = scripted();
    const load = vi.fn<() => Promise<FormulaEngine>>();
    mount(view({ nodes: [text('value', 'plain')] }), server, { loadFormula: load });
    await settled();
    expect(load).not.toHaveBeenCalled();
  });
});

describe('identity', () => {
  it('view_principal_switch_clears_before_paint', async () => {
    const { server, calls } = scripted();
    const subject = view({
      state: { open: { schema: { type: 'boolean' }, default: false } },
      sources: { rows: { kind: 'query', collection: 'tasks', select: ['name'], pageSize: 1 } },
      actions: {
        reveal: { kind: 'setState', name: 'open', value: true },
        dialog: { kind: 'openDialog', nodeId: 'box' },
      },
      nodes: [
        text('value', name('rows')),
        section('box', [text('inBox', 'in the dialog')]),
        section('opened', [text('state', 'revealed')], { visible: { $state: 'open' } }),
        button('go', 'Go', ['reveal', 'dialog']),
      ],
    });
    const atCommit: boolean[] = [];
    let switchTo: (principal: string) => void = () => {};
    renderBlock(
      <PrincipalSwitcher
        subject={subject}
        bind={(set) => (switchTo = set)}
        onCommit={() => atCommit.push(document.body.textContent?.includes('first user') === true)}
      />,
      { server },
    );
    await settled();
    calls[0]?.answer([{ name: 'first user' }]);
    await settled();
    expect(screen.getByTestId('view-node-value')).toHaveTextContent('first user');
    fireEvent.click(screen.getByRole('button', { name: 'Go' }));
    await settled();
    expect(screen.getByTestId('view-node-state')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    const previous = calls.length;

    // Pending read of the old principal, switched away from before it lands.
    act(() => switchTo('tenant:two'));
    expect(atCommit.at(-1)).toBe(false);
    expect(screen.queryByText('first user')).not.toBeInTheDocument();
    expect(screen.queryByTestId('view-node-state')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await settled();
    expect(calls).toHaveLength(previous + 1);
    calls[previous]?.answer([{ name: 'second user' }]);
    await settled();
    expect(screen.getByTestId('view-node-value')).toHaveTextContent('second user');
  });

  it('a late answer of the old principal lands nowhere', async () => {
    const { server, calls } = scripted();
    const subject = view({
      sources: { rows: { kind: 'query', collection: 'tasks', select: ['name'], pageSize: 1 } },
      nodes: [text('value', name('rows'))],
    });
    let switchTo: (principal: string) => void = () => {};
    renderBlock(<PrincipalSwitcher subject={subject} bind={(set) => (switchTo = set)} />, { server });
    await settled();
    act(() => switchTo('tenant:two'));
    await settled();
    expect(calls[0]?.signal?.aborted).toBe(true);
    calls[0]?.answer([{ name: 'old' }]);
    await settled();
    expect(screen.queryByText('old')).not.toBeInTheDocument();
  });
});

describe('actions', () => {
  it('view_remote_action_never_autoretries', async () => {
    const { server, calls } = scripted();
    const invoke = vi.fn<(input: Readonly<Record<string, unknown>>) => Promise<void>>(async () => {
      await server.client.post('/api/operations', { data: {} });
    });
    const adapters: ViewAdapters = { service: { 'core.run': invoke } };
    mount(
      view({
        actions: {
          run: { kind: 'invoke', adapter: 'service', operation: 'core.run', input: { rank: 2 } },
          done: { kind: 'toast', message: 'All done', severity: 'success' },
        },
        nodes: [button('go', 'Run', ['run', 'done'])],
      }),
      server,
      { adapters },
    );
    await settled();
    // Nothing runs from mounting.
    expect(invoke).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    await settled();
    expect(screen.getByRole('button', { name: 'Run' })).toBeDisabled();
    expect(calls).toHaveLength(1);
    expect(invoke).toHaveBeenCalledWith({ rank: 2 }, expect.anything());

    calls[0]?.fail(503);
    await settled();
    await settled();
    expect(calls).toHaveLength(1);
    const notice = screen.getByTestId('view-node-go-error');
    expect(notice.closest('[data-code]')).toHaveAttribute('data-code', 'VIEW_ACTION_FAILED');
    expect(notice).not.toHaveTextContent('secret');
    expect(screen.queryByText('All done')).not.toBeInTheDocument();

    // Only the user's Retry sends it again, and the rest of the event follows success.
    fireEvent.click(within(notice).getByRole('button', { name: 'Retry' }));
    await settled();
    expect(calls).toHaveLength(2);
    expect(invoke).toHaveBeenCalledTimes(2);
    calls[1]?.answer([]);
    await settled();
    expect(await screen.findByText('All done')).toBeInTheDocument();
  });

  it('an adapter that is not installed fails closed and offers no retry', async () => {
    const { server } = scripted();
    mount(
      view({
        actions: { run: { kind: 'invoke', adapter: 'flow', operation: 'core.absent' } },
        nodes: [button('go', 'Run', ['run'])],
      }),
      server,
    );
    await settled();
    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    await settled();
    const notice = screen.getByTestId('view-node-go-error');
    expect(notice.closest('[data-code]')).toHaveAttribute('data-code', 'VIEW_ADAPTER_UNAVAILABLE');
    expect(within(notice).queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
    fireEvent.click(within(notice).getByRole('button', { name: 'Cancel' }));
    await settled();
    expect(screen.queryByTestId('view-node-go-error')).not.toBeInTheDocument();
  });

  it('navigates by route name, and opens and closes a dialog', async () => {
    const { server } = scripted();
    const { navigate } = mount(
      view({
        state: { row: { schema: { type: 'string', maxLength: 8 }, default: 'r1' } },
        actions: {
          go: { kind: 'navigate', routeId: 'core.app.record', params: { id: { $state: 'row' }, collection: 'tasks' } },
          open: { kind: 'openDialog', nodeId: 'box' },
          close: { kind: 'closeDialog', nodeId: 'box' },
        },
        nodes: [
          button('nav', 'Open record', ['go']),
          button('opener', 'Details', ['open']),
          section('box', [text('inside', 'in the dialog'), button('closer', 'Done', ['close'])], {
            props: { title: 'Box' },
          }),
        ],
      }),
      server,
    );
    await settled();
    fireEvent.click(screen.getByRole('button', { name: 'Open record' }));
    await settled();
    expect(navigate).toHaveBeenCalledWith('core.app.record', { id: 'r1', collection: 'tasks' });
    expect(screen.queryByText('in the dialog')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Details' }));
    await settled();
    expect(within(screen.getByRole('dialog')).getByText('in the dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    await settled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('submitForm drives a record form and stops the event when the save fails', async () => {
    const server = sampleServer();
    const { navigate } = mount(
      view({
        actions: {
          save: { kind: 'submitForm', nodeId: 'form' },
          done: { kind: 'toast', message: 'Saved', severity: 'success' },
        },
        nodes: [
          component('form', 'kn.record-form', {
            props: { collection: 'tasks', routes: { list: 'core.list', detail: 'core.detail' } },
          }),
          button('save', 'Save from the view', ['save', 'done']),
        ],
      }),
      server,
    );
    await screen.findByTestId('record-form');
    fireEvent.click(screen.getByRole('button', { name: 'Save from the view' }));
    await settled();
    // The required title is empty: the form keeps its errors and nothing more runs.
    expect(navigate).not.toHaveBeenCalled();
    expect(screen.queryByText('Saved')).not.toBeInTheDocument();
    expect(server.requests.filter((request) => request.method === 'POST')).toHaveLength(0);
    await userEvent.type(screen.getByTestId('field-title'), 'A task');
    fireEvent.click(screen.getByRole('button', { name: 'Save from the view' }));
    expect(await screen.findByText('Saved')).toBeInTheDocument();
    expect(server.requests.filter((request) => request.method === 'POST')).toHaveLength(1);
  });

  it('a draft shows again in a remounted form, and typing writes it', async () => {
    const server = sampleServer();
    const write = vi.fn();
    const drafts = { read: () => ({ title: 'kept' }), write };
    mount(
      view({
        nodes: [
          component('form', 'kn.record-form', {
            props: { collection: 'tasks', routes: { list: 'core.list', detail: 'core.detail' } },
          }),
        ],
      }),
      server,
      { drafts },
    );
    const box = await screen.findByTestId('field-title');
    await waitFor(() => expect(box).toHaveValue('kept'));
    await userEvent.type(box, '!');
    expect(write).toHaveBeenLastCalledWith('form', expect.objectContaining({ title: 'kept!' }));
  });
});

describe('flow.launch (kn-dev spec p3/12 C13)', () => {
  const COPY: Readonly<Record<string, string>> = {
    'core.flows.launch.title': 'Run this flow?',
    'core.flows.launch.run': 'Run',
    'core.flows.launch.cancel': 'Cancel',
  };
  const message = (key: string) => COPY[key];

  // Each case its own toast text: the toaster outlives a test.
  function launchView(started: string): AdmittedView {
    return view({
      actions: {
        run: {
          kind: 'invoke',
          adapter: 'flow',
          operation: 'flow.launch',
          input: { flow: 'close_claim', collection: { $route: 'collection' }, id: { $route: 'id' } },
        },
        done: { kind: 'toast', message: started, severity: 'success' },
      },
      nodes: [button('go', 'Run flow', ['run', 'done'])],
    });
  }

  async function clickRun(started: string): Promise<{ readonly calls: Call[] }> {
    const { server, calls } = scripted();
    mount(launchView(started), server, {
      adapters: { flow: createFlowAdapter() },
      routeParams: { collection: 'claims', id: 'c1' },
      message,
    });
    await settled();
    fireEvent.click(screen.getByRole('button', { name: 'Run flow' }));
    await settled();
    return { calls };
  }

  it('flow.launch reads the flow, confirms with its display name and launches with the record', async () => {
    const { calls } = await clickRun('Flow started');
    // The read first, by name, for its display name only; nothing is asked before it answers.
    expect(calls).toHaveLength(1);
    expect(calls[0]?.method).toBe('GET');
    expect(calls[0]?.url.pathname).toBe('/example/api/flows');
    expect(calls[0]?.url.searchParams.get('filter[name][eq]')).toBe('close_claim');
    expect(calls[0]?.url.searchParams.get('fields[flows]')).toBe('displayName');
    expect(screen.queryByTestId('flow-launch-dialog')).not.toBeInTheDocument();

    calls[0]?.answer([{ displayName: 'Close the {claim}' }]);
    await settled();
    const dialog = await screen.findByTestId('flow-launch-dialog');
    expect(within(dialog).getByRole('heading', { name: 'Run this flow?' })).toBeInTheDocument();
    // The server's name, as text in its own element: never a message, so `{claim}` stays.
    expect(within(dialog).getByTestId('flow-launch-name')).toHaveTextContent('Close the {claim}');
    expect(within(dialog).getByTestId('flow-launch-cancel')).toHaveTextContent('Cancel');
    expect(calls).toHaveLength(1);

    fireEvent.click(within(dialog).getByTestId('flow-launch-confirm'));
    await settled();
    expect(screen.queryByTestId('flow-launch-dialog')).not.toBeInTheDocument();
    expect(calls).toHaveLength(2);
    expect(calls[1]?.method).toBe('POST');
    expect(calls[1]?.url.pathname).toBe('/example/api/flow-runs');
    expect(calls[1]?.body).toEqual({
      data: {
        type: 'flow-runs',
        attributes: { input: {} },
        relationships: {
          flow: { data: { type: 'flows', id: 'row-0' } },
          record: { data: { type: 'claims', id: 'c1' } },
        },
      },
    });
    // It resolves on the launch's answer, not on the run: the next action follows.
    expect(screen.queryByText('Flow started')).not.toBeInTheDocument();
    calls[1]?.answer([]);
    await settled();
    expect(await screen.findByText('Flow started')).toBeInTheDocument();
    expect(calls).toHaveLength(2);
  });

  it('flow.launch stops at a refused read with no dialog and no launch', async () => {
    const { calls } = await clickRun('Started after a read');
    // A member without MANAGE_WORKFLOWS: the read answers 403.
    calls[0]?.fail(403);
    await settled();
    await settled();
    expect(screen.queryByTestId('flow-launch-dialog')).not.toBeInTheDocument();
    expect(calls).toHaveLength(1);
    const notice = screen.getByTestId('view-node-go-error');
    expect(notice.closest('[data-code]')).toHaveAttribute('data-code', 'VIEW_ACTION_FAILED');
    expect(notice).not.toHaveTextContent('secret');
    expect(screen.queryByText('Started after a read')).not.toBeInTheDocument();
  });

  it('cancel ends the action list with no launch', async () => {
    const { calls } = await clickRun('Started after a cancel');
    calls[0]?.answer([{ displayName: 'Close the claim' }]);
    await settled();
    fireEvent.click(await screen.findByTestId('flow-launch-cancel'));
    await settled();
    expect(screen.queryByTestId('flow-launch-dialog')).not.toBeInTheDocument();
    expect(calls).toHaveLength(1);
    // No error and no next action: the event simply ends, and the button is free again.
    expect(screen.queryByTestId('view-node-go-error')).not.toBeInTheDocument();
    expect(screen.queryByText('Started after a cancel')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run flow' })).toBeEnabled();
  });

  it('a refused launch fails the action and is never resubmitted', async () => {
    const { calls } = await clickRun('Started after a refusal');
    calls[0]?.answer([{ displayName: 'Close the claim' }]);
    await settled();
    fireEvent.click(await screen.findByTestId('flow-launch-confirm'));
    await settled();
    calls[1]?.fail(409);
    await settled();
    await settled();
    expect(calls).toHaveLength(2);
    const notice = screen.getByTestId('view-node-go-error');
    expect(notice.closest('[data-code]')).toHaveAttribute('data-code', 'VIEW_ACTION_FAILED');
    expect(screen.queryByText('Started after a refusal')).not.toBeInTheDocument();
    // Only the user's Retry runs it again, from the read and the confirmation.
    fireEvent.click(within(notice).getByRole('button', { name: 'Retry' }));
    await settled();
    expect(calls).toHaveLength(3);
    expect(calls[2]?.method).toBe('GET');
    expect(screen.queryByTestId('flow-launch-dialog')).not.toBeInTheDocument();
  });
});

describe('bindings', () => {
  it('$message renders the key visibly without a catalog, and fills values with one', async () => {
    const { server } = scripted();
    const subject = view({
      state: { who: { schema: { type: 'string', maxLength: 8 }, default: 'Ada' } },
      nodes: [
        component('heading', 'kn.page-header', {
          props: { title: { $message: 'core.greeting', values: { who: { $state: 'who' } } } },
        }),
      ],
    });
    const { unmount } = mount(subject, server);
    await settled();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('core.greeting');
    unmount();
    mount(subject, server, { message: (key, values) => `${key} for ${String(values.who)}` });
    await settled();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('core.greeting for Ada');
  });

  it("a module route button's label takes a $message (kn-dev spec p4/12 C16, C20)", async () => {
    const { server } = scripted();
    const subject = view({
      nodes: [
        component('subscribe', 'kn.module-route-button', {
          props: {
            module: 'acc-billing',
            route: 'checkout-sessions',
            label: { $message: 'module.acc-billing.subscribe' },
            type: 'checkout-sessions',
            body: { plan: { $route: 'id' } },
          },
        }),
      ],
    });
    renderBlock(
      <ViewRuntime
        view={subject}
        routeParams={{ id: 'p1' }}
        principalKey="tenant:one"
        message={(key) => (key === 'module.acc-billing.subscribe' ? 'Subscribe' : undefined)}
      />,
      {
        server,
        moduleRoutes: [
          { module: 'acc-billing', key: 'checkout-sessions', path: '/checkout-sessions', methods: ['POST'] },
        ],
      },
    );
    await settled();
    expect(screen.getByTestId('module-route-button')).toHaveTextContent('Subscribe');
  });

  it('$route reads path and literal target parameters as strings', async () => {
    const { server } = scripted();
    mount(view({ nodes: [text('a', { $route: 'id' }), text('b', { $route: 'flag' })] }), server, {
      routeParams: { id: 'x7', flag: true },
    });
    await settled();
    expect(screen.getByTestId('view-node-a')).toHaveTextContent('x7');
    expect(screen.getByTestId('view-node-b')).toHaveTextContent('true');
  });

  it('a path never reads the prototype chain', async () => {
    const { server, calls } = scripted();
    mount(
      view({
        sources: { rows: { kind: 'query', collection: 'tasks', select: ['name'], pageSize: 1 } },
        nodes: [text('value', { $source: 'rows', path: ['data', 'length', 'toString'] })],
      }),
      server,
    );
    await settled();
    calls[0]?.answer([{ name: 'a' }]);
    await settled();
    expect(screen.getByTestId('view-node-value')).toHaveTextContent('');
  });

  it('table parts render in a real table, with the node test ids on the parts', async () => {
    const { server } = scripted();
    const silent = vi.spyOn(console, 'error');
    const cell = (id: string, value: string) =>
      component(id, 'kn.table-cell', { slots: { children: [text(`${id}T`, value)] } });
    mount(
      view({
        nodes: [
          component('t', 'kn.table', {
            slots: {
              children: [
                component('b', 'kn.table-body', {
                  slots: {
                    children: [
                      component('r', 'kn.table-row', {
                        slots: { children: [cell('c', 'cell text'), component('odd', 'kn.removed-component')] },
                      }),
                    ],
                  },
                }),
              ],
            },
          }),
        ],
      }),
      server,
    );
    await settled();
    const row = screen.getByTestId('view-node-r');
    expect(row.tagName).toBe('TR');
    expect(within(row).getByTestId('view-node-c').tagName).toBe('TD');
    expect(within(row).getByTestId('view-node-odd-unsupported').closest('td')).not.toBeNull();
    expect(silent).not.toHaveBeenCalled();
  });
});

describe('render read', () => {
  it('asks for nothing with a name outside the grammar, and tells 404 from the rest', async () => {
    const { server, calls } = scripted();
    await expect(readView(server.client, '../other')).resolves.toEqual({ kind: 'not-found' });
    expect(calls).toHaveLength(0);
    const missing = readView(server.client, 'core.sample');
    await vi.waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.url.pathname).toBe('/example/api/ui-views/core.sample/render');
    calls[0]?.fail(404);
    await expect(missing).resolves.toEqual({ kind: 'not-found' });
    const refused = readView(server.client, 'core.sample');
    await vi.waitFor(() => expect(calls).toHaveLength(2));
    calls[1]?.fail(403);
    await expect(refused).resolves.toMatchObject({ kind: 'unavailable' });
  });
});

const writeRefused = vi.fn();

function Writer(): ReactNode {
  const api = useApi();
  return (
    <>
      <button type="button" onClick={() => void api.post('/api/things', {}).catch(writeRefused)}>
        Write
      </button>
      <a href="/elsewhere">Away</a>
    </>
  );
}

describe('preview', () => {
  it('view_preview_is_inert: reads run; navigate, submit, invoke and block writes do not', async () => {
    const user = userEvent.setup();
    const onInert = vi.fn();
    const invoke = vi.fn();
    const definition = {
      actions: {
        go: { kind: 'navigate', routeId: 'app.records', params: {} },
        call: { kind: 'invoke', adapter: 'module', operation: 'run', input: {} },
        send: { kind: 'submitForm', nodeId: 'nothing' },
      },
      nodes: [button('a', 'Go', ['go']), button('b', 'Call', ['call']), button('c', 'Send', ['send'])],
    } as unknown as Partial<ViewDefinition>;
    renderBlock(
      <ViewRuntime
        view={view(definition)}
        routeParams={{}}
        principalKey="p"
        adapters={{ module: { run: invoke } }}
        preview={{ onInert }}
      />,
    );
    await user.click(await screen.findByRole('button', { name: 'Go' }));
    await user.click(screen.getByRole('button', { name: 'Call' }));
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(onInert.mock.calls.map(([action]) => action)).toEqual(['navigate', 'invoke', 'submitForm']);
    expect(invoke).not.toHaveBeenCalled();
  });

  it('view_preview_is_inert: a block writes nothing and a link stays on the page', async () => {
    const user = userEvent.setup();
    const onInert = vi.fn();
    const entry = {
      key: 'kn.writer',
      version: '1.0.0',
      bundle: null,
      props: { type: 'object', properties: {}, additionalProperties: false },
      slots: [],
      events: [],
      Component: Writer,
    } as unknown as ViewRegistryEntry;
    renderBlock(
      <ViewRuntime
        view={view({ nodes: [component('w', 'kn.writer')] })}
        routeParams={{}}
        principalKey="p"
        registry={createViewRegistry([entry])}
        preview={{ onInert }}
      />,
    );
    await user.click(await screen.findByRole('button', { name: 'Write' }));
    await user.click(screen.getByRole('link', { name: 'Away' }));
    expect(writeRefused).toHaveBeenCalledOnce();
    expect(onInert.mock.calls.map(([action]) => action)).toEqual(['submitForm', 'navigate']);
  });
});

describe('upgrades', () => {
  const upgrader: ViewUpgrader = {
    from: { key: 'kn.section', major: 1 },
    to: { key: 'kn.section.v2', version: '2.0.0' },
    upgrade: (node) => ({ heading: node.props.title }),
  };

  it('view_upgrader_pure_concurrent_etag', async () => {
    const definition: ViewDefinition = deepFreeze({
      schemaVersion: 1,
      state: {},
      sources: {},
      actions: {},
      nodes: [
        section('outer', [section('inner', [text('t', 'x')], { props: { title: 'Inner' } })], {
          props: { title: 'Outer' },
        }),
      ],
    });
    const snapshot = JSON.stringify(definition);
    const first = previewViewUpgrade(definition, [upgrader]);
    const second = previewViewUpgrade(definition, [upgrader]);
    // Pure: the input is untouched, and the same input gives the same output.
    expect(JSON.stringify(definition)).toBe(snapshot);
    expect(second).toEqual(first);
    expect(first.upgraded).toEqual(['inner', 'outer']);
    expect(first.diagnostics).toEqual([]);
    const outer = first.definition.nodes[0] as ViewDefinitionComponentNode;
    expect(outer).toMatchObject({ type: 'kn.section.v2', componentVersion: '2.0.0', props: { heading: 'Outer' } });

    // Applying is one PATCH with If-Match; a concurrent edit is the caller's, with no retry.
    const { server, calls } = scripted();
    const applied = applyViewUpgrade(server.client, 'row-1', first.definition, '"v1"');
    const outcome = expect(applied).rejects.toMatchObject({ status: 412 });
    await vi.waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.method).toBe('PATCH');
    expect(calls[0]?.url.pathname).toBe('/example/api/ui-views/row-1');
    calls[0]?.fail(412);
    await outcome;
    await settled();
    expect(calls).toHaveLength(1);
  });

  it('an unrelated major is left alone', () => {
    const definition: ViewDefinition = {
      schemaVersion: 1,
      state: {},
      sources: {},
      actions: {},
      nodes: [section('a', [], { componentVersion: '2.0.0' })],
    };
    expect(previewViewUpgrade(definition, [upgrader]).upgraded).toEqual([]);
  });
});
