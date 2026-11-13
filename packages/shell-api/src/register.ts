// `registerComponent` (kn-dev spec p4/08 C21, Annex E): what a module's components entry exports,
// one per component. It takes the key, never the descriptor: the descriptor is a data file beside
// the code and reaches the package, never a chunk (spec p2/09 C7). The shell's loader checks that
// each expose's export is this frozen object, with the expose's key and kind (spec p4/08 C9).
import type { RecordAction } from '@kn/blocks';
import type { ComponentType, ReactNode } from 'react';

/**
 * A module block's props: the view runtime's component props (spec p2/29) without the record
 * form's controls, which are first-party.
 */
export interface ModuleComponentProps {
  /** The node's `view-node-<id>`. */
  readonly testId: string;
  /** The node's id. */
  readonly nodeId: string;
  /** Tenant, view and node id, for what a browser keeps per node. */
  readonly storageKey: string;
  /** Resolved and checked against the component's contract. */
  readonly props: Readonly<Record<string, unknown>>;
  /** The rendered children of each slot the node fills. */
  readonly slots: Readonly<Record<string, ReactNode>>;
  /** Handlers of the events the node wires. */
  readonly on: Readonly<Record<string, () => void>>;
  /** An action of this node is running: a second activation does nothing. */
  readonly pending: boolean;
}

export interface ModuleBlock {
  readonly key: string;
  readonly kind: 'block';
  readonly value: ComponentType<ModuleComponentProps>;
}

export interface ModuleAction {
  readonly key: string;
  readonly kind: 'action';
  readonly value: RecordAction;
}

/** One component a module bundle exposes: a block, or a record action. */
export type ModuleComponent = ModuleBlock | ModuleAction;

/** The `$$typeof` of the React exotic components that are components: `memo`, `forwardRef`, `lazy`. */
const EXOTIC = new Set<symbol>([Symbol.for('react.memo'), Symbol.for('react.forward_ref'), Symbol.for('react.lazy')]);

const isObject = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null;

function isComponent(value: unknown): boolean {
  if (typeof value === 'function') {
    return true;
  }
  if (!isObject(value)) {
    return false;
  }
  const tag = value.$$typeof;
  return typeof tag === 'symbol' && EXOTIC.has(tag);
}

function isRecordAction(value: unknown): value is RecordAction {
  return (
    isObject(value) &&
    !('$$typeof' in value) &&
    typeof value.key === 'string' &&
    typeof value.labelKey === 'string' &&
    isComponent(value.Dialog) &&
    (value.visible === undefined || typeof value.visible === 'function')
  );
}

/**
 * Registers one module component under `key`: `kind` `block` for a React component (a function,
 * or a `memo`, `forwardRef` or `lazy` component), `action` for a `RecordAction` whose own `key` is
 * `key`. Any other value throws. The result is frozen.
 */
export function registerComponent(key: string, value: ComponentType<ModuleComponentProps>): ModuleBlock;
export function registerComponent(key: string, value: RecordAction): ModuleAction;
export function registerComponent(
  key: string,
  value: ComponentType<ModuleComponentProps> | RecordAction,
): ModuleComponent;
export function registerComponent(key: string, value: unknown): ModuleComponent {
  if (typeof key !== 'string' || key.length === 0) {
    throw new TypeError('registerComponent: the key must be a non-empty string');
  }
  if (isComponent(value)) {
    return Object.freeze({ key, kind: 'block', value: value as ComponentType<ModuleComponentProps> });
  }
  if (isRecordAction(value)) {
    if (value.key !== key) {
      throw new TypeError(`registerComponent: the record action's key ${value.key} is not ${key}`);
    }
    return Object.freeze({ key, kind: 'action', value });
  }
  throw new TypeError(`registerComponent: ${key} is neither a React component nor a RecordAction`);
}
