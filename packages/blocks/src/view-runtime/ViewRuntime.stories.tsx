import type { ViewRenderDocumentEffectiveLimits } from '@kn/sdk';
import type { Story, StoryDefault } from '@ladle/react';
import { useState } from 'react';
import { FakeBlocks, ROUTES, sampleServer } from '../testing/harness.tsx';
import type { AdmittedView } from './render.ts';
import { ViewError, ViewLoading, ViewNotFound } from './states.tsx';
import { ViewRuntime } from './ViewRuntime.tsx';

/** A declarative view under the story harness's CSP and Trusted Types (spec p2/29). */
export default {
  title: 'blocks/ViewRuntime',
  meta: { components: ['kn.page-header', 'kn.section', 'kn.record-list', 'kn.button'] },
} satisfies StoryDefault;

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

const node = { kind: 'component', componentVersion: '1.0.0', props: {}, slots: {}, events: {} } as const;

const SAMPLE: AdmittedView = {
  name: 'core.sample',
  area: 'app',
  contentHash: 'a'.repeat(64),
  limits: LIMITS,
  subjectId: 'subject',
  tenantId: 'tenant',
  definition: {
    schemaVersion: 1,
    state: { open: { schema: { type: 'boolean' }, default: false } },
    sources: {},
    actions: { toggle: { kind: 'setState', name: 'open', value: true } },
    nodes: [
      { ...node, id: 'header', type: 'kn.page-header', props: { title: 'Sample view' } },
      {
        ...node,
        id: 'body',
        type: 'kn.section',
        props: { title: 'Tasks' },
        slots: {
          children: [{ ...node, id: 'list', type: 'kn.record-list', props: { collection: 'tasks', routes: ROUTES } }],
        },
      },
      {
        ...node,
        id: 'more',
        type: 'kn.button',
        slots: { children: [{ kind: 'text', id: 'moreLabel', value: 'Show more' }] },
        events: { click: ['toggle'] },
      },
      {
        ...node,
        id: 'details',
        type: 'kn.section',
        visible: { $state: 'open' },
        slots: { children: [{ kind: 'text', id: 'detailsText', value: 'More details' }] },
      },
      { ...node, id: 'next', type: 'kn.section', componentVersion: '2.0.0' },
    ],
  },
};

export const Default: Story = () => {
  const [server] = useState(() => sampleServer());
  return (
    <FakeBlocks server={server}>
      <ViewRuntime view={SAMPLE} routeParams={{}} principalKey="sample" />
    </FakeBlocks>
  );
};

export const Loading: Story = () => {
  const [server] = useState(() => sampleServer());
  return (
    <FakeBlocks server={server}>
      <ViewLoading />
    </FakeBlocks>
  );
};

export const NotFound: Story = () => {
  const [server] = useState(() => sampleServer());
  return (
    <FakeBlocks server={server}>
      <ViewNotFound />
    </FakeBlocks>
  );
};

export const Unavailable: Story = () => {
  const [server] = useState(() => sampleServer());
  return (
    <FakeBlocks server={server}>
      <ViewError onRetry={() => {}} />
    </FakeBlocks>
  );
};
