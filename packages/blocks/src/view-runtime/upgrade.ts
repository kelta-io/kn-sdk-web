/**
 * Explicit component upgrades (spec p2/29 R16, Q3): a packaged pure function rewrites a node of a
 * retired major into its replacement. `previewViewUpgrade` touches nothing; `applyViewUpgrade` is
 * one ordinary `ui-views` PATCH with `If-Match`. Nothing here runs in the background, and a
 * refused write is the caller's to resolve: there is no retry.
 */
import { type ApiClient, records, type ViewDefinition, type ViewDefinitionComponentNode } from '@kn/sdk';
import { structureProblems, type ViewProblem } from './check.ts';
import { deepFreeze, isRecord, jsonCopy } from './values.ts';

export interface ViewUpgrader {
  readonly from: { readonly key: string; readonly major: number };
  readonly to: { readonly key: string; readonly version: string };
  /** Pure: receives a frozen node and returns the replacement's props. No I/O, no state. */
  upgrade(node: ViewDefinitionComponentNode): Readonly<Record<string, unknown>>;
}

export interface ViewUpgradePreview {
  readonly definition: ViewDefinition;
  /** Ids of the rewritten nodes. */
  readonly upgraded: readonly string[];
  readonly diagnostics: readonly ViewProblem[];
}

function majorOf(version: string): number {
  return Number(version.split('.')[0]);
}

function rewrite(value: unknown, upgraders: readonly ViewUpgrader[], upgraded: string[]): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => rewrite(item, upgraders, upgraded));
  }
  if (!isRecord(value) || value.kind !== 'component') {
    return value;
  }
  const node = value as unknown as ViewDefinitionComponentNode;
  const slots = Object.fromEntries(
    Object.entries(node.slots).map(([name, children]) => [name, rewrite(children, upgraders, upgraded)]),
  );
  const upgrader = upgraders.find(
    (item) => item.from.key === node.type && item.from.major === majorOf(node.componentVersion),
  );
  if (upgrader === undefined) {
    return { ...node, slots };
  }
  upgraded.push(node.id);
  return {
    ...node,
    type: upgrader.to.key,
    componentVersion: upgrader.to.version,
    props: jsonCopy(upgrader.upgrade(deepFreeze(jsonCopy(node)))),
    slots,
  };
}

/** The upgraded definition and its diagnostics. `definition` is left exactly as it was. */
export function previewViewUpgrade(definition: ViewDefinition, upgraders: readonly ViewUpgrader[]): ViewUpgradePreview {
  const upgraded: string[] = [];
  const next = {
    ...jsonCopy(definition),
    nodes: rewrite(jsonCopy(definition.nodes), upgraders, upgraded),
  } as ViewDefinition;
  return { definition: next, upgraded, diagnostics: structureProblems(next) };
}

/** Saves a reviewed preview. A concurrent edit answers an error: the caller shows it, and retries nothing. */
export async function applyViewUpgrade(
  client: ApiClient,
  id: string,
  definition: ViewDefinition,
  ifMatch: string,
): Promise<void> {
  await records(client, 'ui-views').update(id, { attributes: { definition } } as never, { ifMatch });
}
