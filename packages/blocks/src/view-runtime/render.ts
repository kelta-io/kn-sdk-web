/** The render read (spec p2/29 → Metadata, admission and render) and its checks. */
import {
  type ApiClient,
  classifyError,
  type ViewDefinition,
  type ViewRenderDocument,
  type ViewRenderDocumentEffectiveLimits,
  type ViewRenderDocumentMeta,
} from '@kn/sdk';
import { limitProblems, structureProblems, type ViewProblem } from './check.ts';
import { deepFreeze, isRecord } from './values.ts';

const VIEW_NAME = /^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)+$/;
const COUNTER = /^[1-9][0-9]{0,18}$/;
const REVISION = /^(0|[1-9][0-9]{0,18})$/;
const HASH = /^[0-9a-f]{64}$/;
/** The largest value a counter may hold, compared by digits: never through a JavaScript number. */
const MAX_COUNTER = '9223372036854775807';

/** The schema ceilings of `view-render.v1`: each effective limit is at least 1 and at most this. */
const LIMIT_CEILINGS: Readonly<Record<keyof ViewRenderDocumentEffectiveLimits, number>> = {
  maxBytes: 16777216,
  maxNodes: 10000,
  maxDepth: 128,
  maxSources: 64,
  maxActions: 1024,
  maxSourceConcurrency: 16,
  maxSourcePageSize: 1000,
  maxBindingSegments: 64,
  sourceTimeoutMs: 5000,
  maxActionsPerEvent: 64,
};

export function isViewName(name: string): boolean {
  return name.length <= 100 && VIEW_NAME.test(name);
}

function inRange(digits: string): boolean {
  return digits.length < MAX_COUNTER.length || (digits.length === MAX_COUNTER.length && digits <= MAX_COUNTER);
}

const isCounter = (value: unknown): boolean => typeof value === 'string' && COUNTER.test(value) && inRange(value);
const isRevision = (value: unknown): boolean => typeof value === 'string' && REVISION.test(value) && inRange(value);

function limitsOk(limits: unknown): limits is ViewRenderDocumentEffectiveLimits {
  if (!isRecord(limits)) {
    return false;
  }
  return Object.entries(LIMIT_CEILINGS).every(([name, ceiling]) => {
    const value = limits[name];
    return Number.isSafeInteger(value) && (value as number) >= 1 && (value as number) <= ceiling;
  });
}

function stampOk(stamp: unknown): boolean {
  return (
    isRecord(stamp) &&
    isRevision(stamp.authzRevision) &&
    isCounter(stamp.catalogGeneration) &&
    isCounter(stamp.limitGeneration) &&
    isCounter(stamp.globalGeneration) &&
    typeof stamp.subjectId === 'string' &&
    typeof stamp.tenantId === 'string'
  );
}

/**
 * What makes a render document unusable: its envelope, its stamp, its limits, then the definition
 * against the structure checks and those limits. The server is the authority; this refuses a
 * skewed or malformed answer before any of it renders.
 */
export function viewRenderProblems(document: unknown, name: string): ViewProblem[] {
  const refuse: ViewProblem[] = [{ code: 'VIEW_INVALID', pointer: '' }];
  if (!isRecord(document) || !isRecord(document.data)) {
    return refuse;
  }
  const { data } = document;
  const { attributes, meta } = data;
  if (data.type !== 'view-renders' || data.id !== name || !isRecord(attributes) || !isRecord(meta)) {
    return refuse;
  }
  if (attributes.contractVersion !== 1) {
    return [{ code: 'VIEW_CONTRACT_UNSUPPORTED', pointer: '/contractVersion' }];
  }
  if (
    (attributes.area !== 'app' && attributes.area !== 'setup') ||
    typeof attributes.contentHash !== 'string' ||
    !HASH.test(attributes.contentHash) ||
    !stampOk(meta.viewStamp) ||
    !limitsOk(meta.effectiveLimits)
  ) {
    return refuse;
  }
  const structure = structureProblems(attributes.definition);
  return structure.length > 0 ? structure : limitProblems(attributes.definition, meta.effectiveLimits);
}

/** The admitted view, frozen: the parts the runtime reads. */
export interface AdmittedView {
  readonly name: string;
  readonly area: 'app' | 'setup';
  readonly contentHash: string;
  readonly definition: ViewDefinition;
  readonly limits: ViewRenderDocumentEffectiveLimits;
  readonly subjectId: string;
  readonly tenantId: string;
}

/** The checked document's parts; `null` when `viewRenderProblems` finds anything. */
export function admittedView(document: unknown, name: string): AdmittedView | null {
  if (viewRenderProblems(document, name).length > 0) {
    return null;
  }
  const { data } = document as ViewRenderDocument;
  const meta = data.meta as ViewRenderDocumentMeta;
  return deepFreeze({
    name,
    area: data.attributes.area,
    contentHash: data.attributes.contentHash,
    definition: data.attributes.definition as ViewDefinition,
    limits: meta.effectiveLimits,
    subjectId: meta.viewStamp.subjectId,
    tenantId: meta.viewStamp.tenantId,
  });
}

export type ViewRead =
  | { readonly kind: 'view'; readonly view: AdmittedView }
  | { readonly kind: 'not-found' }
  /** `503`, `403`, a timeout, a network failure or a malformed answer: never disguised as a `404`. */
  | { readonly kind: 'unavailable'; readonly error: unknown };

/**
 * One admission: `GET /api/ui-views/{name}/render`. Every render is admitted by Core; nothing here
 * is cached. A name outside the grammar is not-found without a request. A caller's abort rethrows.
 */
export async function readView(
  client: ApiClient,
  name: string,
  options: { readonly signal?: AbortSignal } = {},
): Promise<ViewRead> {
  if (!isViewName(name)) {
    return { kind: 'not-found' };
  }
  try {
    const response = await client.get<unknown>(`/api/ui-views/${name}/render`, options);
    const view = admittedView(response.data, name);
    return view === null
      ? { kind: 'unavailable', error: new TypeError('The render document is not usable') }
      : { kind: 'view', view };
  } catch (error) {
    if (options.signal?.aborted === true) {
      throw error;
    }
    return classifyError(error) === 'not-found' ? { kind: 'not-found' } : { kind: 'unavailable', error };
  }
}
