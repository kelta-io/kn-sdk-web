/**
 * The headless core of one mounted view (spec p2/29): its typed state, the sources, the action
 * runner and the binding resolver, with no React. One controller lives for one mounted view
 * version under one principal: a new principal, tenant or definition is a new controller, and
 * `stop` makes every late completion of the old one a no-op.
 *
 * Reads go through the ordinary record API as the signed-in caller. A generation captured before
 * a read or an action must still match before its result touches anything.
 */
import type { FormulaEnvironment, FormulaFieldSchema, FormulaValue, FormulaValues } from '@kn/formula';
import {
  type ApiClient,
  classifyError,
  records,
  type ViewDefinition,
  type ViewDefinitionAction,
  type ViewDefinitionComponentNode,
  type ViewDefinitionNode,
  type ViewDefinitionQuerySource,
  type ViewDefinitionSource,
  type ViewRenderDocumentEffectiveLimits,
} from '@kn/sdk';
import {
  bindingRefs,
  isBinding,
  isControl,
  sourceDependencies,
  sourceInputs,
  sourceOrder,
  walkNodes,
} from './check.ts';
import { FormulaHost, type FormulaLoader, fieldTypeOf } from './formula.ts';
import { createViewState, type ViewState } from './state.ts';
import { canonical, deepFreeze, isRecord, ownValue } from './values.ts';

/** What a binding resolved to. Missing or denied data stays missing; nothing coerces it. */
export type Resolved =
  | { readonly kind: 'value'; readonly value: unknown }
  | { readonly kind: 'missing' }
  | { readonly kind: 'pending' }
  | { readonly kind: 'error' };

const MISSING: Resolved = { kind: 'missing' };
const PENDING: Resolved = { kind: 'pending' };
const FAILED: Resolved = { kind: 'error' };

/**
 * A question an adapter puts to the user before it acts (spec p2/41 R19), rendered by the
 * runtime. `title`, `confirm` and `cancel` are message keys; `name` is data from the server, shown
 * as text in its own element, outside any message. Test ids: `<testId>-dialog`, `<testId>-name`,
 * `<testId>-confirm`, `<testId>-cancel`.
 */
export interface ViewConfirmPrompt {
  readonly testId: string;
  readonly title: string;
  readonly name: string;
  readonly confirm: string;
  readonly cancel: string;
}

/** What the runtime gives an adapter for one run. */
export interface ViewAdapterContext {
  /** The view's client: the signed-in caller's (a preview's refuses writes). */
  readonly client: ApiClient;
  /** Asks the user; true to go on. False when they cancel or the view goes away. */
  confirm(prompt: ViewConfirmPrompt): Promise<boolean>;
}

/** An adapter's run that the user stopped: the event's action list ends there, with no error. */
export const ADAPTER_CANCELLED = 'cancelled';

/**
 * A registered extension action (spec p2/29 Q2). No adapter means the capability is not installed.
 * A rejection is the action's failure; resolving with `ADAPTER_CANCELLED` ends the action list
 * quietly; any other value is success.
 */
export type ViewAdapter = (input: Readonly<Record<string, unknown>>, context: ViewAdapterContext) => Promise<unknown>;
export type ViewAdapters = Readonly<
  Partial<Record<'module' | 'service' | 'flow', Readonly<Record<string, ViewAdapter>>>>
>;

export type ToastSeverity = 'info' | 'success' | 'warning' | 'error';

export interface ViewPorts {
  readonly client: ApiClient;
  navigate(route: string, params: Readonly<Record<string, string>>): void;
  toast(message: string, severity: ToastSeverity): void;
  /** The text of a `$message` key; undefined renders the key, visibly (spec p2/41 → Copy). */
  message(key: string, values: Readonly<Record<string, unknown>>): string | undefined;
  readonly loadFormula: FormulaLoader;
  formulaEnvironment(): FormulaEnvironment;
  readonly adapters?: ViewAdapters | undefined;
  /** Asks the user for an adapter; without it an adapter that asks gets false. */
  readonly confirm?: ((prompt: ViewConfirmPrompt) => Promise<boolean>) | undefined;
  /** Preview (spec p2/35 R15): a navigation, submit or invoke does not run, and this is told instead. */
  readonly inert?: ((action: InertAction) => void) | undefined;
}

/** The actions a preview does not run. */
export type InertAction = 'navigate' | 'submitForm' | 'invoke';

export type ActionFailureCode =
  | 'VIEW_STATE_INVALID'
  | 'VIEW_ACTION_FAILED'
  | 'VIEW_ACTION_UNRESOLVED'
  | 'VIEW_ADAPTER_UNAVAILABLE';

export interface ActionFailure {
  readonly code: ActionFailureCode;
  /** A remote action may be tried again, by the user only. */
  readonly retryable: boolean;
}

type ReadSpec =
  | {
      readonly kind: 'query';
      readonly collection: string;
      readonly select: readonly string[];
      readonly filter: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
      readonly sort: readonly string[] | undefined;
      readonly pageSize: number;
    }
  | { readonly kind: 'record'; readonly collection: string; readonly select: readonly string[]; readonly id: string };

interface Read {
  readonly key: string;
  readonly spec: ReadSpec;
  status: 'queued' | 'running' | 'ready' | 'error';
  value: unknown;
  denied: boolean;
  users: number;
  readonly abort: AbortController;
  timer: ReturnType<typeof setTimeout> | null;
  /** Holds a concurrency slot until settled or abandoned. */
  slot: boolean;
}

interface SourceEntry {
  /** The canonical input of the current read, or null when none is wanted. */
  key: string | null;
  /** Why there is no read: nobody holds it, or its input is not available. */
  blocked: 'idle' | 'pending' | 'missing' | 'error';
}

/** Completed reads kept for this mounted view: one read per canonical input. */
const MAX_KEPT_READS = 64;

type Input =
  | { readonly kind: 'ready'; readonly key: string; readonly spec: ReadSpec }
  | { readonly kind: 'pending' | 'missing' | 'error' | 'idle' };

export class ViewController {
  readonly definition: ViewDefinition;
  readonly limits: ViewRenderDocumentEffectiveLimits;
  private readonly state: ViewState;
  private readonly formula: FormulaHost;
  private readonly entries = new Map<string, SourceEntry>();
  private readonly order: readonly string[];
  private readonly reads = new Map<string, Read>();
  private readonly queue: Read[] = [];
  private readonly holds = new Map<string, number>();
  private readonly listeners = new Set<() => void>();
  private readonly nodes = new Map<string, ViewDefinitionNode>();
  private readonly dialogs = new Set<string>();
  private readonly dialogTargets = new Set<string>();
  private readonly forms = new Map<string, () => Promise<boolean>>();
  private readonly running = new Set<string>();
  private readonly failures = new Map<
    string,
    { readonly failure: ActionFailure; readonly event: string; readonly index: number }
  >();
  private route: Readonly<Record<string, string>>;
  private active = 0;
  private generation = 0;
  private live = false;
  private scheduled = false;
  private revision = 0;

  constructor(
    definition: ViewDefinition,
    limits: ViewRenderDocumentEffectiveLimits,
    route: Readonly<Record<string, string>>,
    private readonly ports: ViewPorts,
  ) {
    this.definition = deepFreeze(definition);
    this.limits = limits;
    this.route = route;
    this.state = createViewState(definition.state);
    this.order = sourceOrder(definition.sources) ?? [];
    this.formula = new FormulaHost(ports.loadFormula, ports.formulaEnvironment(), () => this.changed());
    for (const name of this.order) {
      this.entries.set(name, { key: null, blocked: 'idle' });
    }
    for (const { node } of walkNodes(definition.nodes)) {
      this.nodes.set((node as ViewDefinitionNode).id, node as ViewDefinitionNode);
    }
    for (const action of Object.values(definition.actions)) {
      if (action.kind === 'openDialog' || action.kind === 'closeDialog') {
        this.dialogTargets.add(action.nodeId);
      }
    }
  }

  // ---- lifecycle --------------------------------------------------------------------------

  /** Admitted and mounted: control reads start now. */
  start(): void {
    if (this.live) {
      return;
    }
    this.live = true;
    this.schedule();
  }

  /** Aborts every read and retires the generation. Safe to `start` again (React's strict effects). */
  stop(): void {
    this.live = false;
    this.generation += 1;
    for (const read of this.reads.values()) {
      this.abandon(read);
    }
    this.reads.clear();
    this.queue.length = 0;
    this.active = 0;
    for (const entry of this.entries.values()) {
      entry.key = null;
      entry.blocked = 'idle';
    }
    this.running.clear();
    this.formula.release();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  version = (): number => this.revision;

  private changed(): void {
    this.revision += 1;
    for (const listener of [...this.listeners]) {
      listener();
    }
    this.schedule();
  }

  /** Coalesces a burst of mounts, holds and completions into one reconcile. */
  private schedule(): void {
    if (this.scheduled) {
      return;
    }
    this.scheduled = true;
    queueMicrotask(() => {
      this.scheduled = false;
      this.reconcile();
    });
  }

  setRoute(route: Readonly<Record<string, string>>): void {
    if (canonical(route) !== canonical(this.route)) {
      this.route = route;
      this.changed();
    }
  }

  // ---- bindings ---------------------------------------------------------------------------

  /** A literal stays itself; a binding resolves against the current route, state and sources. */
  resolve(value: unknown): Resolved {
    if (!isBinding(value)) {
      return { kind: 'value', value };
    }
    if (typeof value.$route === 'string') {
      const param = ownValue(this.route, value.$route);
      return typeof param === 'string' ? { kind: 'value', value: param } : MISSING;
    }
    if (typeof value.$state === 'string') {
      return this.state.declared(value.$state) ? { kind: 'value', value: this.state.values()[value.$state] } : MISSING;
    }
    if (typeof value.$source === 'string') {
      return this.resolveSource(value.$source, value.path);
    }
    if (typeof value.$message === 'string') {
      return this.resolveMessage(value.$message, value.values);
    }
    if (typeof value.$formula === 'string') {
      return this.resolveFormula(value.$formula, value.inputs);
    }
    return FAILED;
  }

  private resolveSource(name: string, path: unknown): Resolved {
    const status = this.sourceStatus(name);
    if (status.kind !== 'value') {
      return status;
    }
    let current = status.value;
    for (const segment of Array.isArray(path) ? path : []) {
      current = ownValue(current, segment as string | number);
      if (current === undefined) {
        return MISSING;
      }
    }
    return { kind: 'value', value: current };
  }

  private resolveMessage(key: string, values: unknown): Resolved {
    const resolved: Record<string, unknown> = {};
    for (const [name, binding] of Object.entries(isRecord(values) ? values : {})) {
      const value = this.resolve(binding);
      if (value.kind === 'pending' || value.kind === 'error') {
        return value;
      }
      if (value.kind === 'value') {
        resolved[name] = value.value;
      }
    }
    return { kind: 'value', value: this.ports.message(key, resolved) ?? key };
  }

  private resolveFormula(expression: string, inputs: unknown): Resolved {
    const schema: Record<string, { readonly type: FormulaFieldSchema[string]['type']; readonly nullable: true }> = {};
    const values: Record<string, FormulaValue | undefined> = {};
    for (const [name, binding] of Object.entries(isRecord(inputs) ? inputs : {})) {
      const value = this.resolve(binding);
      if (value.kind !== 'value') {
        // A missing or denied input cannot become present through a formula.
        return value;
      }
      const stateName = isRecord(binding) && typeof binding.$state === 'string' ? binding.$state : null;
      const type = fieldTypeOf(stateName === null ? undefined : this.state.schemaOf(stateName), value.value);
      if (type === null) {
        return MISSING;
      }
      schema[name] = { type, nullable: true };
      values[name] = value.value as FormulaValue;
    }
    return this.formula.evaluate(expression, schema, values as FormulaValues);
  }

  // ---- sources ----------------------------------------------------------------------------

  /** The whole normalized result of a source, or why there is none. */
  sourceStatus(name: string): Resolved {
    const entry = this.entries.get(name);
    if (entry === undefined) {
      return MISSING;
    }
    if (entry.key === null) {
      return entry.blocked === 'missing' ? MISSING : entry.blocked === 'error' ? FAILED : PENDING;
    }
    const read = this.reads.get(entry.key);
    if (read === undefined || read.status === 'queued' || read.status === 'running') {
      return PENDING;
    }
    return read.status === 'ready' ? { kind: 'value', value: read.value } : FAILED;
  }

  /** Control sources that failed, for the view-level diagnostics. */
  failedControls(): readonly string[] {
    return this.order.filter(
      (name) => isControl(this.definition.sources[name]) && this.sourceStatus(name).kind === 'error',
    );
  }

  /**
   * An enabled mounted consumer's hold on its sources. Releasing the last hold aborts a pending
   * read; control sources need no hold.
   */
  hold(names: readonly string[]): () => void {
    for (const name of names) {
      this.holds.set(name, (this.holds.get(name) ?? 0) + 1);
    }
    this.schedule();
    return () => {
      for (const name of names) {
        const count = (this.holds.get(name) ?? 1) - 1;
        if (count <= 0) {
          this.holds.delete(name);
        } else {
          this.holds.set(name, count);
        }
      }
      this.schedule();
    };
  }

  /** Repeats a failed read, and nothing else (spec p2/29 R8). */
  retrySource(name: string): void {
    const entry = this.entries.get(name);
    if (entry?.key === null || entry === undefined) {
      return;
    }
    const read = this.reads.get(entry.key);
    if (read?.status === 'error') {
      this.reads.delete(read.key);
      entry.key = null;
      entry.blocked = 'pending';
      this.changed();
    }
  }

  /** Control sources plus every held source and its dependency closure. */
  private needed(): Set<string> {
    const needed = new Set<string>();
    const visit = (name: string): void => {
      if (needed.has(name) || !Object.hasOwn(this.definition.sources, name)) {
        return;
      }
      needed.add(name);
      for (const dependency of sourceDependencies(this.definition.sources[name])) {
        visit(dependency);
      }
    };
    for (const name of this.order) {
      if (isControl(this.definition.sources[name]) || this.holds.has(name)) {
        visit(name);
      }
    }
    return needed;
  }

  private inputOf(source: ViewDefinitionSource): Input {
    const resolved = new Map<string, unknown>();
    for (const { value, pointer } of sourceInputs(source)) {
      const result = this.resolve(value);
      if (result.kind !== 'value') {
        // An unavailable prerequisite never widens the query.
        return { kind: result.kind };
      }
      const usable =
        typeof result.value === 'string' ||
        (source.kind === 'query' &&
          (typeof result.value === 'number' || typeof result.value === 'boolean' || Array.isArray(result.value)));
      if (!usable) {
        return { kind: 'missing' };
      }
      resolved.set(pointer, result.value);
    }
    const spec = source.kind === 'record' ? recordSpec(source, resolved) : querySpec(source, resolved);
    return { kind: 'ready', key: canonical(spec), spec };
  }

  private reconcile(): void {
    if (!this.live) {
      return;
    }
    const needed = this.needed();
    let moved = false;
    for (const name of this.order) {
      const entry = this.entries.get(name) as SourceEntry;
      const source = this.definition.sources[name] as ViewDefinitionSource;
      const input: Input = needed.has(name) ? this.inputOf(source) : { kind: 'idle' };
      const key = input.kind === 'ready' ? input.key : null;
      if (entry.key !== key) {
        moved = true;
        if (entry.key !== null) {
          this.releaseRead(entry.key);
        }
        entry.key = key;
        if (input.kind === 'ready') {
          this.acquireRead(input.key, input.spec);
        }
      }
      if (input.kind !== 'ready' && entry.blocked !== input.kind) {
        moved = true;
        entry.blocked = input.kind;
      }
    }
    this.pump();
    if (moved) {
      this.revision += 1;
      for (const listener of [...this.listeners]) {
        listener();
      }
    }
  }

  private acquireRead(key: string, spec: ReadSpec): void {
    const known = this.reads.get(key);
    if (known !== undefined) {
      known.users += 1;
      return;
    }
    const read: Read = {
      key,
      spec,
      status: 'queued',
      value: undefined,
      denied: false,
      users: 1,
      abort: new AbortController(),
      timer: null,
      slot: false,
    };
    this.reads.set(key, read);
    this.queue.push(read);
  }

  private releaseRead(key: string): void {
    const read = this.reads.get(key);
    if (read === undefined) {
      return;
    }
    read.users -= 1;
    if (read.users > 0) {
      return;
    }
    if (read.status === 'ready') {
      this.trimReads();
      return;
    }
    this.abandon(read);
    this.reads.delete(key);
  }

  /** Oldest unused results go first; a read still in use is never dropped. */
  private trimReads(): void {
    for (const read of this.reads.values()) {
      if (this.reads.size <= MAX_KEPT_READS) {
        return;
      }
      if (read.users === 0 && read.status === 'ready') {
        this.reads.delete(read.key);
      }
    }
  }

  /** Aborts a read and gives its slot back at once: a late completion finds nothing to do. */
  private abandon(read: Read): void {
    if (read.status === 'queued' || read.status === 'running') {
      read.abort.abort();
    }
    if (read.timer !== null) {
      clearTimeout(read.timer);
      read.timer = null;
    }
    if (read.slot) {
      read.slot = false;
      this.active -= 1;
    }
    const queued = this.queue.indexOf(read);
    if (queued !== -1) {
      this.queue.splice(queued, 1);
    }
  }

  private pump(): void {
    while (this.active < this.limits.maxSourceConcurrency) {
      const read = this.queue.shift();
      if (read === undefined) {
        return;
      }
      this.launch(read);
    }
  }

  private launch(read: Read): void {
    const generation = this.generation;
    read.status = 'running';
    read.slot = true;
    this.active += 1;
    read.timer = setTimeout(() => read.abort.abort(), this.limits.sourceTimeoutMs);
    const settle = (apply: () => void): void => {
      // A late completion of an abandoned read or a retired generation changes nothing.
      if (generation !== this.generation || this.reads.get(read.key) !== read || !read.slot) {
        return;
      }
      if (read.timer !== null) {
        clearTimeout(read.timer);
        read.timer = null;
      }
      read.slot = false;
      this.active -= 1;
      apply();
      this.changed();
    };
    this.fetch(read.spec, read.abort.signal).then(
      (value) =>
        settle(() => {
          read.status = 'ready';
          read.value = value;
        }),
      (error: unknown) =>
        settle(() => {
          read.status = 'error';
          read.denied = classifyError(error) === 'forbidden';
        }),
    );
  }

  /** One page, through the ordinary record API; the result is frozen and holds only `data` and `meta`. */
  private async fetch(spec: ReadSpec, signal: AbortSignal): Promise<unknown> {
    const fields = spec.select.length > 0 ? { [spec.collection]: spec.select } : undefined;
    const api = records(this.ports.client, spec.collection);
    if (spec.kind === 'record') {
      const found = await api.get(spec.id, { ...(fields === undefined ? {} : { fields }), signal });
      return deepFreeze({ data: found.document.data });
    }
    const page = await api.list(
      {
        filter: spec.filter as never,
        ...(spec.sort === undefined ? {} : { sort: spec.sort as never }),
        page: { number: 1, size: spec.pageSize },
        ...(fields === undefined ? {} : { fields }),
      },
      { signal },
    );
    const rows = page.document.data;
    if (!Array.isArray(rows) || rows.length > spec.pageSize) {
      throw new TypeError('A source answered more rows than its page');
    }
    return deepFreeze({ data: rows, meta: page.document.meta });
  }

  // ---- nodes ------------------------------------------------------------------------------

  /** Strict boolean true mounts; pending shows chrome; anything else hides (spec p2/29 R11). */
  visibility(node: ViewDefinitionNode): 'show' | 'hide' | 'pending' | 'error' {
    if (node.visible === undefined || node.visible === true) {
      return 'show';
    }
    if (node.visible === false) {
      return 'hide';
    }
    const result = this.resolve(node.visible);
    if (result.kind === 'pending' || result.kind === 'error') {
      return result.kind;
    }
    return result.kind === 'value' && result.value === true ? 'show' : 'hide';
  }

  /** The consumer sources a mounted node reads: its props, text and action inputs. */
  sourcesOf(node: ViewDefinitionNode): readonly string[] {
    const refs: unknown[] = [];
    const collect = (value: unknown): void => {
      if (isBinding(value)) {
        refs.push(value);
      } else if (Array.isArray(value)) {
        value.forEach(collect);
      } else if (isRecord(value)) {
        Object.values(value).forEach(collect);
      }
    };
    if (node.kind === 'text') {
      collect(node.value);
    } else {
      collect(node.props);
      for (const list of Object.values(node.events)) {
        for (const id of list) {
          collect(this.definition.actions[id]);
        }
      }
    }
    const names = refs.flatMap((binding) => bindingRefs(binding)).filter((ref) => ref.kind === 'source');
    return [...new Set(names.map((ref) => ref.name))].filter((name) => !isControl(this.definition.sources[name]));
  }

  isDialogTarget(nodeId: string): boolean {
    return this.dialogTargets.has(nodeId);
  }

  dialogOpen(nodeId: string): boolean {
    return this.dialogs.has(nodeId);
  }

  closeDialog(nodeId: string): void {
    if (this.dialogs.delete(nodeId)) {
      this.changed();
    }
  }

  /** A form block's submit, for `submitForm`. `true` once the record is saved. */
  bindForm(nodeId: string, submit: () => Promise<boolean>): () => void {
    this.forms.set(nodeId, submit);
    return () => {
      this.forms.delete(nodeId);
    };
  }

  // ---- actions ----------------------------------------------------------------------------

  isPending(nodeId: string, event: string): boolean {
    return this.running.has(`${nodeId}\u0000${event}`);
  }

  actionFailure(nodeId: string): ActionFailure | undefined {
    return this.failures.get(nodeId)?.failure;
  }

  /** The user's activation of an event; a second one while the first runs does nothing. */
  dispatch(nodeId: string, event: string): Promise<void> {
    return this.runFrom(nodeId, event, 0);
  }

  /** The user's explicit Retry: the failed action once more, then the rest of the event. */
  retryAction(nodeId: string): Promise<void> {
    const failed = this.failures.get(nodeId);
    if (failed === undefined || !failed.failure.retryable) {
      return Promise.resolve();
    }
    return this.runFrom(nodeId, failed.event, failed.index);
  }

  dismissFailure(nodeId: string): void {
    if (this.failures.delete(nodeId)) {
      this.changed();
    }
  }

  private async runFrom(nodeId: string, event: string, start: number): Promise<void> {
    const node = this.nodes.get(nodeId);
    const pending = `${nodeId}\u0000${event}`;
    if (!this.live || node?.kind !== 'component' || this.running.has(pending)) {
      return;
    }
    const list = (node as ViewDefinitionComponentNode).events[event] ?? [];
    const generation = this.generation;
    this.running.add(pending);
    this.failures.delete(nodeId);
    this.changed();
    try {
      for (let index = start; index < list.length; index += 1) {
        const action = this.definition.actions[list[index] as string] as ViewDefinitionAction;
        const failure = await this.run(action, generation);
        if (generation !== this.generation) {
          return;
        }
        if (failure === 'stop') {
          return;
        }
        if (failure !== null) {
          this.failures.set(nodeId, { failure, event, index });
          return;
        }
      }
    } finally {
      if (generation === this.generation) {
        this.running.delete(pending);
        this.changed();
      }
    }
  }

  private inputsOf(values: Readonly<Record<string, unknown>> | undefined): Record<string, unknown> | null {
    const resolved: Record<string, unknown> = {};
    for (const [name, value] of Object.entries(values ?? {})) {
      const result = this.resolve(value);
      if (result.kind !== 'value') {
        return null;
      }
      resolved[name] = result.value;
    }
    return resolved;
  }

  /** One action: `null` on success, `'stop'` when a form kept its own errors or the user cancelled, else the failure. */
  private async run(action: ViewDefinitionAction, generation: number): Promise<ActionFailure | 'stop' | null> {
    switch (action.kind) {
      case 'setState': {
        const value = this.resolve(action.value);
        const committed = value.kind === 'value' && this.state.replace(action.name, value.value);
        return committed ? null : { code: 'VIEW_STATE_INVALID', retryable: false };
      }
      case 'navigate': {
        if (this.ports.inert !== undefined) {
          this.ports.inert('navigate');
          return null;
        }
        const params = this.inputsOf(action.params);
        if (params === null || Object.values(params).some((value) => typeof value !== 'string')) {
          return { code: 'VIEW_ACTION_UNRESOLVED', retryable: false };
        }
        this.ports.navigate(action.routeId, params as Record<string, string>);
        return null;
      }
      case 'openDialog':
        this.dialogs.add(action.nodeId);
        return null;
      case 'closeDialog':
        this.dialogs.delete(action.nodeId);
        return null;
      case 'toast': {
        const message = this.resolve(action.message);
        if (message.kind !== 'value' || typeof message.value !== 'string') {
          return { code: 'VIEW_ACTION_UNRESOLVED', retryable: false };
        }
        this.ports.toast(message.value, action.severity);
        return null;
      }
      case 'submitForm': {
        if (this.ports.inert !== undefined) {
          this.ports.inert('submitForm');
          return null;
        }
        const submit = this.forms.get(action.nodeId);
        if (submit === undefined) {
          return { code: 'VIEW_ACTION_UNRESOLVED', retryable: false };
        }
        try {
          return (await submit()) ? null : 'stop';
        } catch {
          return { code: 'VIEW_ACTION_FAILED', retryable: false };
        }
      }
      case 'invoke': {
        if (this.ports.inert !== undefined) {
          this.ports.inert('invoke');
          return null;
        }
        const adapter = this.ports.adapters?.[action.adapter];
        const handler =
          adapter !== undefined && Object.hasOwn(adapter, action.operation) ? adapter[action.operation] : undefined;
        if (handler === undefined) {
          return { code: 'VIEW_ADAPTER_UNAVAILABLE', retryable: false };
        }
        const input = this.inputsOf(action.input);
        if (input === null) {
          return { code: 'VIEW_ACTION_UNRESOLVED', retryable: false };
        }
        const context: ViewAdapterContext = {
          client: this.ports.client,
          confirm: (prompt) => this.ports.confirm?.(prompt) ?? Promise.resolve(false),
        };
        try {
          return (await handler(input, context)) === ADAPTER_CANCELLED ? 'stop' : null;
        } catch {
          // Never retried here: an ambiguous answer may mean the effect happened.
          return generation === this.generation ? { code: 'VIEW_ACTION_FAILED', retryable: true } : null;
        }
      }
    }
  }
}

function recordSpec(source: Extract<ViewDefinitionSource, { kind: 'record' }>, inputs: Map<string, unknown>): ReadSpec {
  return {
    kind: 'record',
    collection: source.collection,
    select: source.select,
    id: String(inputs.get('/id')),
  };
}

function querySpec(source: ViewDefinitionQuerySource, inputs: Map<string, unknown>): ReadSpec {
  const filter: Record<string, Record<string, unknown>> = {};
  for (const [field, operations] of Object.entries(source.filter ?? {})) {
    filter[field] = Object.fromEntries(
      Object.keys(operations).map((operator) => [operator, inputs.get(`/filter/${field}/${operator}`)]),
    );
  }
  return {
    kind: 'query',
    collection: source.collection,
    select: source.select,
    filter,
    sort: source.sort,
    pageSize: source.pageSize,
  };
}
