/**
 * The view runtime's `flow` adapter (kn-dev spec p3/12 C13): one operation, `flow.launch`, input
 * `{flow, collection?, id?, input?}`. It reads the flow by name, confirms with the flow's
 * `displayName` from that read, then launches a run and resolves on the launch's answer; it never
 * waits for the run. The host registers it: `adapters={{ flow: createFlowAdapter() }}`.
 */
import type { JsonApiResource } from '@kn/sdk';
import { ADAPTER_CANCELLED, type ViewAdapter, type ViewAdapterContext } from './controller.ts';
import { isRecord } from './values.ts';

/** The adapter's one operation. */
export const FLOW_LAUNCH = 'flow.launch';

/** The confirmation's copy (`ui-messages` rows of area `app`, seeded by kn-core) and test ids. */
export const FLOW_LAUNCH_PROMPT = {
  testId: 'flow-launch',
  title: 'core.flows.launch.title',
  confirm: 'core.flows.launch.run',
  cancel: 'core.flows.launch.cancel',
} as const;

interface LaunchInput {
  readonly flow: string;
  readonly record: { readonly type: string; readonly id: string } | null;
  readonly input: Readonly<Record<string, unknown>>;
}

/** The resolved input, or an error: a launch never guesses at a record or an input. */
function launchInput(input: Readonly<Record<string, unknown>>): LaunchInput {
  const { flow, collection, id } = input;
  if (typeof flow !== 'string' || flow === '') {
    throw new Error('flow.launch: `flow` names no flow');
  }
  const named = (value: unknown): value is string => typeof value === 'string' && value !== '';
  if ((collection !== undefined || id !== undefined) && !(named(collection) && named(id))) {
    throw new Error('flow.launch: `collection` and `id` name a record together');
  }
  const runInput = input.input ?? {};
  if (!isRecord(runInput)) {
    throw new Error('flow.launch: `input` is an object');
  }
  return { flow, record: named(collection) && named(id) ? { type: collection, id } : null, input: runInput };
}

interface FlowList {
  readonly data: readonly JsonApiResource[];
}

async function launch(
  raw: Readonly<Record<string, unknown>>,
  { client, confirm }: ViewAdapterContext,
): Promise<typeof ADAPTER_CANCELLED | undefined> {
  const { flow, record, input } = launchInput(raw);
  // The read needs MANAGE_WORKFLOWS: a member's click fails here, before any dialog (D7).
  const read = await client.get<FlowList>('/api/flows', {
    query: [
      ['filter[name][eq]', flow],
      ['fields[flows]', 'displayName'],
    ],
  });
  const found = read.data.data[0];
  if (found === undefined) {
    throw new Error('flow.launch: no such flow');
  }
  const { displayName } = found.attributes;
  const name = typeof displayName === 'string' && displayName !== '' ? displayName : flow;
  if (!(await confirm({ ...FLOW_LAUNCH_PROMPT, name }))) {
    return ADAPTER_CANCELLED;
  }
  // A write is never retried by the client; a failure here is the action's (Retry is the user's).
  await client.post('/api/flow-runs', {
    data: {
      type: 'flow-runs',
      attributes: { input },
      relationships: {
        flow: { data: { type: 'flows', id: found.id } },
        ...(record === null ? {} : { record: { data: record } }),
      },
    },
  });
  return undefined;
}

/** The `flow` adapter's operations, for `ViewRuntime`'s `adapters.flow`. */
export function createFlowAdapter(): Readonly<Record<string, ViewAdapter>> {
  return { [FLOW_LAUNCH]: launch };
}
