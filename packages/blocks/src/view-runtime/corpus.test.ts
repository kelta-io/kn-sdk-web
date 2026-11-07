/**
 * kn-protocol's golden corpus against the client's own structural checks (spec p2/29 §5), so the
 * runtime and Core's validator refuse the same definitions. Formula typing is the one rule the
 * corpus holds that the client does not check.
 */
import type { ViewRenderDocumentEffectiveLimits } from '@kn/sdk';
import { describe, expect, it } from 'vitest';
import corpus from '../../../sdk/src/schemas/view-corpus.v1.json' with { type: 'json' };
import { catalogProblems, limitProblems, structureProblems, type ViewComponentContract } from './check.ts';
import type { ValueSchema } from './values.ts';

interface CorpusCase {
  readonly name: string;
  readonly valid: boolean;
  readonly errors: readonly { readonly code: string; readonly pointer: string }[];
  readonly definition: unknown;
}

const catalog = new Map<string, ViewComponentContract>(
  corpus.catalog.map((entry) => [
    entry.key,
    {
      key: entry.key,
      version: entry.version,
      props: entry.propsSchema as ValueSchema,
      slots: entry.slots,
      events: entry.events.map((event: { readonly name: string } | string) =>
        typeof event === 'string' ? event : event.name,
      ),
    },
  ]),
);

const problems = (definition: unknown) => [
  ...structureProblems(definition),
  ...catalogProblems(definition, (key) => catalog.get(key)),
];

describe('view-corpus.v1', () => {
  it.each(corpus.cases as readonly CorpusCase[])('$name', ({ definition, valid, errors }) => {
    const found = problems(definition);
    if (valid) {
      expect(found).toEqual([]);
    }
    for (const error of errors) {
      expect(found).toContainEqual(error);
    }
  });
});

describe('effective limits', () => {
  const limits: ViewRenderDocumentEffectiveLimits = {
    maxBytes: 4096,
    maxNodes: 2,
    maxDepth: 2,
    maxSources: 1,
    maxActions: 1,
    maxSourceConcurrency: 1,
    maxSourcePageSize: 10,
    maxBindingSegments: 2,
    sourceTimeoutMs: 100,
    maxActionsPerEvent: 1,
  };
  const text = (id: string) => ({ kind: 'text', id, value: 'x' });
  const section = (id: string, children: readonly unknown[]) => ({
    kind: 'component',
    id,
    type: 'kn.section',
    componentVersion: '1.0.0',
    props: {},
    slots: { children },
    events: {},
  });
  const definition = (over: object) => ({ schemaVersion: 1, state: {}, sources: {}, actions: {}, nodes: [], ...over });
  const query = (pageSize: number) => ({ kind: 'query', collection: 'tasks', select: [], pageSize });

  it('accepts the boundary values', () => {
    const atLimit = definition({
      nodes: [section('a', [text('b')])],
      sources: { rows: query(10) },
      actions: { go: { kind: 'closeDialog', nodeId: 'a' } },
    });
    expect(limitProblems(atLimit, limits)).toEqual([]);
  });

  it.each([
    ['nodes', definition({ nodes: [text('a'), text('b'), text('c')] }), '/nodes'],
    [
      'depth',
      definition({ nodes: [section('a', [section('b', [text('c')])])] }),
      '/nodes/0/slots/children/0/slots/children/0',
    ],
    ['sources', definition({ sources: { a: query(1), b: query(1) } }), '/sources'],
    ['page size', definition({ sources: { a: query(11) } }), '/sources/a/pageSize'],
    ['bytes', definition({ nodes: [{ kind: 'text', id: 'a', value: 'x'.repeat(4096) }] }), ''],
    [
      'binding segments',
      definition({ nodes: [{ kind: 'text', id: 'a', value: { $source: 'a', path: ['data', 0, 'id'] } }] }),
      '/nodes/0/value/path',
    ],
  ])('refuses %s over the limit, naming the pointer', (_, over, pointer) => {
    expect(limitProblems(over, limits)).toContainEqual({ code: 'VIEW_LIMIT_EXCEEDED', pointer });
  });
});
