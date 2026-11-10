import type { JsonApiResource } from '@kn/sdk';

/**
 * A record's `meta.approval` (kn-dev spec p3/12 C1): what the caller may do about the record's
 * approval now. Core serves it on a single-record read only, and only when the collection has an
 * active approval process or the record has a pending request.
 *
 * Hand-written from the spec until kn-protocol's `openapi/core/records.yaml` carries it; then
 * `RecordResource['meta']` holds the generated type and this one follows it.
 */
export interface ApprovalState {
  /** The collection has an active process, nothing is pending, and the caller may update the record. A hint: a submit may still find no process applies. */
  readonly submittable: boolean;
  readonly pending: PendingApproval | null;
}

export interface PendingApproval {
  /** The pending `approval-requests` id. */
  readonly request: string;
  /** The submitter's user id. */
  readonly submittedBy: string;
  /** The current step's name. */
  readonly currentStep: string;
  /** The caller's own `PENDING` `approval-assignments` id, while they may still decide. */
  readonly assignment?: string | undefined;
  /** The caller may recall the request now. */
  readonly recallable: boolean;
  /** The caller may cancel the request (`MANAGE_APPROVALS`). */
  readonly cancellable: boolean;
  /** What the pinned process's editability refuses this caller while the request is pending. */
  readonly locked: { readonly update: boolean; readonly delete: boolean };
}

function isObject(value: unknown): value is Readonly<Record<string, unknown>> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function pendingOf(value: unknown): PendingApproval | null | undefined {
  if (value === null) {
    return null;
  }
  if (!isObject(value) || !isObject(value.locked)) {
    return undefined;
  }
  const { request, submittedBy, currentStep, assignment, recallable, cancellable, locked } = value;
  if (
    typeof request !== 'string' ||
    typeof submittedBy !== 'string' ||
    typeof currentStep !== 'string' ||
    (assignment !== undefined && assignment !== null && typeof assignment !== 'string')
  ) {
    return undefined;
  }
  return {
    request,
    submittedBy,
    currentStep,
    ...(typeof assignment === 'string' ? { assignment } : {}),
    recallable: recallable === true,
    cancellable: cancellable === true,
    // A lock the server serves in any other shape is a lock: the page never offers more than asked.
    locked: { update: locked.update !== false, delete: locked.delete !== false },
  };
}

/**
 * The record's approval state, or null when the record carries none (no process and nothing
 * pending, a list row, or a malformed member). Pass it a single-record read: lists never carry it.
 */
export function approvalState(record: Pick<JsonApiResource, 'meta'>): ApprovalState | null {
  const value = record.meta?.approval;
  if (!isObject(value)) {
    return null;
  }
  const pending = pendingOf(value.pending ?? null);
  if (pending === undefined) {
    return null;
  }
  return { submittable: value.submittable === true, pending };
}
