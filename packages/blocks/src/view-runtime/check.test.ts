import { describe, expect, it } from 'vitest';
import { catalogProblems, structureProblems } from './check.ts';
import { createViewRegistry } from './registry.tsx';

const registry = createViewRegistry();
const contractOf = (key: string) => registry.get(key);

function definition(actions: Readonly<Record<string, unknown>>, nodes: readonly unknown[] = []): unknown {
  return { schemaVersion: 1, state: {}, sources: {}, actions, nodes };
}

function launch(input: unknown): Readonly<Record<string, unknown>> {
  return { kind: 'invoke', adapter: 'flow', operation: 'flow.launch', input };
}

describe('flow.launch (kn-dev spec p3/12 C13)', () => {
  it('flow.launch needs a literal flow', () => {
    const at = { code: 'VIEW_ACTION_INVALID', pointer: '/actions/run/input/flow' };
    // A literal flow, with the record bound from the route: valid.
    expect(
      structureProblems(
        definition({
          run: launch({ flow: 'close_claim', collection: { $route: 'collection' }, id: { $route: 'id' } }),
        }),
      ),
    ).toEqual([]);
    // A bound flow is invalid, reported once, at the input.
    expect(structureProblems(definition({ run: launch({ flow: { $route: 'flow' } }) }))).toEqual([at]);
    expect(structureProblems(definition({ run: launch({ flow: { $state: 'chosen' } }) }))).toEqual([at]);
    // A missing, empty or non-string flow, or no input at all.
    expect(structureProblems(definition({ run: launch({}) }))).toEqual([at]);
    expect(structureProblems(definition({ run: launch({ flow: '' }) }))).toEqual([at]);
    expect(structureProblems(definition({ run: launch({ flow: 3 }) }))).toEqual([at]);
    expect(
      structureProblems(definition({ run: { kind: 'invoke', adapter: 'flow', operation: 'flow.launch' } })),
    ).toEqual([at]);
    // Another operation's input may bind anything its adapter takes.
    expect(
      structureProblems(
        definition({
          run: { kind: 'invoke', adapter: 'module', operation: 'demo.run', input: { flow: { $route: 'x' } } },
        }),
      ),
    ).toEqual([]);
  });
});

describe('the user token (kn-dev spec p3/12 D4)', () => {
  const list = (props: Readonly<Record<string, unknown>>) => ({
    kind: 'component',
    id: 'list',
    type: 'kn.record-list',
    componentVersion: '1.5.0',
    props: { collection: 'tasks', routes: { list: 'core.list', detail: 'core.detail' }, ...props },
    slots: {},
    events: {},
  });

  it('is a literal a fixed filter value takes, and no binding anywhere', () => {
    const mine = list({ fixedFilters: [{ field: 'approver', op: 'eq', value: { $user: 'id' } }] });
    expect(structureProblems(definition({}, [mine]))).toEqual([]);
    expect(catalogProblems(definition({}, [mine]), contractOf)).toEqual([]);
    // A string prop does not take an object.
    const titled = list({ title: { $user: 'id' } });
    expect(structureProblems(definition({}, [titled]))).toEqual([]);
    expect(catalogProblems(definition({}, [titled]), contractOf)).toEqual([
      { code: 'VIEW_PROP_INVALID', pointer: '/nodes/0/props/title' },
    ]);
    // Any other member makes it an unknown binding.
    const other = list({ fixedFilters: [{ field: 'approver', op: 'eq', value: { $user: 'email' } }] });
    expect(structureProblems(definition({}, [other]))).toEqual([
      { code: 'VIEW_BINDING_UNKNOWN', pointer: '/nodes/0/props/fixedFilters/0/value' },
    ]);
    // Outside a component's props it is a binding of no known kind.
    expect(structureProblems(definition({ run: launch({ flow: 'f', input: { $user: 'id' } }) }))).toEqual([
      { code: 'VIEW_BINDING_UNKNOWN', pointer: '/actions/run/input/input' },
    ]);
  });
});
