/**
 * The client's own structural checks of a view definition (spec p2/29 R5, R17): what the server
 * validator refuses, enforced again on what the runtime receives, because a skewed or malformed
 * server cannot be trusted to have run them. The server stays the authority; formula typing has
 * no check here. kn-protocol's `view-corpus.v1.json` keeps these checks in step with Core.
 */
import type { ViewRenderDocumentEffectiveLimits } from '@kn/sdk';
import { isUserToken } from '../userToken.ts';
import { FORBIDDEN_NAMES, isRecord, type ValueSchema, valueProblem } from './values.ts';

export interface ViewProblem {
  /** One of `view-validation.v1`'s diagnostic codes. */
  readonly code: string;
  /** A JSON pointer rooted at the definition. */
  readonly pointer: string;
}

/** What the checks need of a component: the compiled table's shape (`compiled.json`). */
export interface ViewComponentContract {
  readonly key: string;
  readonly version: string;
  readonly props: ValueSchema;
  readonly slots: readonly { readonly name: string; readonly multiple: boolean }[];
  readonly events: readonly string[];
}

const NAME = /^[a-z][A-Za-z0-9]*$/;
const NODE_ID = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/;
const KEY = /^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)+$/;
const FIELD = /^[a-zA-Z][a-zA-Z0-9_]*$/;
const MESSAGE_KEY = /^[a-z][a-zA-Z0-9]*(\.[a-zA-Z0-9-]+)+$/;
const VERSION = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/;
const RESERVED = new Set(['links', 'relationships']);
const STATE_TYPES = new Set(['string', 'boolean', 'integer', 'array', 'object', 'null']);
const STATE_KEYWORDS = new Set([
  'type',
  'maxLength',
  'minLength',
  'pattern',
  'enum',
  'format',
  'minimum',
  'maximum',
  'items',
  'maxItems',
  'properties',
  'required',
  'additionalProperties',
  'x-kn-formula-type',
]);
const MAX_SAFE = Number.MAX_SAFE_INTEGER;
/** Refuses a nesting no bounded view has, before a recursive walk could exhaust the stack. */
const MAX_WALK_DEPTH = 256;

const isName = (value: unknown): value is string =>
  typeof value === 'string' &&
  NAME.test(value) &&
  value.length <= 64 &&
  !FORBIDDEN_NAMES.has(value) &&
  !RESERVED.has(value);
const isField = (value: unknown): value is string =>
  typeof value === 'string' && FIELD.test(value) && value.length <= 100 && !RESERVED.has(value);

/** Every member but these makes an object a different shape. */
function onlyMembers(value: Readonly<Record<string, unknown>>, allowed: readonly string[]): boolean {
  return Object.keys(value).every((name) => allowed.includes(name));
}

/** An object with a `$` member is always read as a binding, valid or not. */
export function isBinding(value: unknown): value is Readonly<Record<string, unknown>> {
  return isRecord(value) && Object.keys(value).some((name) => name.startsWith('$'));
}

export interface BindingRef {
  readonly kind: 'route' | 'state' | 'source';
  readonly name: string;
  /** The pointer of the binding that holds this reference. */
  readonly pointer: string;
}

/** The references of one binding, formula inputs and message values included. */
export function bindingRefs(binding: unknown, pointer = ''): BindingRef[] {
  if (!isRecord(binding)) {
    return [];
  }
  if (typeof binding.$route === 'string') {
    return [{ kind: 'route', name: binding.$route, pointer }];
  }
  if (typeof binding.$state === 'string') {
    return [{ kind: 'state', name: binding.$state, pointer }];
  }
  if (typeof binding.$source === 'string') {
    return [{ kind: 'source', name: binding.$source, pointer }];
  }
  const nested = isRecord(binding.values) ? binding.values : isRecord(binding.inputs) ? binding.inputs : {};
  const member = isRecord(binding.values) ? 'values' : 'inputs';
  return Object.entries(nested).flatMap(([name, inner]) => bindingRefs(inner, `${pointer}/${member}/${name}`));
}

/** Every binding held in a source's input: its `id`, or its filter values. */
export function sourceInputs(source: unknown): readonly { readonly value: unknown; readonly pointer: string }[] {
  if (!isRecord(source)) {
    return [];
  }
  if (source.kind === 'record') {
    return [{ value: source.id, pointer: '/id' }];
  }
  return Object.entries(isRecord(source.filter) ? source.filter : {}).flatMap(([field, operations]) =>
    Object.entries(isRecord(operations) ? operations : {}).map(([operator, value]) => ({
      value,
      pointer: `/filter/${field}/${operator}`,
    })),
  );
}

/** The source names a source's input depends on. */
export function sourceDependencies(source: unknown): string[] {
  return sourceInputs(source)
    .filter(({ value }) => isBinding(value))
    .flatMap(({ value }) => bindingRefs(value))
    .filter((ref) => ref.kind === 'source')
    .map((ref) => ref.name);
}

/** `null` for a cycle, else the names in dependency order. */
export function sourceOrder(sources: Readonly<Record<string, unknown>>): string[] | null {
  const order: string[] = [];
  const marks = new Map<string, 'open' | 'done'>();
  function visit(name: string): boolean {
    const mark = marks.get(name);
    if (mark !== undefined) {
      return mark === 'done';
    }
    marks.set(name, 'open');
    for (const dependency of sourceDependencies(sources[name])) {
      if (Object.hasOwn(sources, dependency) && !visit(dependency)) {
        return false;
      }
    }
    marks.set(name, 'done');
    order.push(name);
    return true;
  }
  return Object.keys(sources).every(visit) ? order : null;
}

interface Scope {
  readonly state: Readonly<Record<string, unknown>>;
  readonly sources: Readonly<Record<string, unknown>>;
}

function plainBindingProblems(binding: unknown, pointer: string, scope: Scope, depth: number): ViewProblem[] {
  if (isRecord(binding) && typeof binding.$formula === 'string') {
    return [{ code: 'VIEW_BINDING_UNKNOWN', pointer }];
  }
  return bindingProblems(binding, pointer, scope, depth);
}

/** What is wrong with one binding: its form, its path and its references. */
function bindingProblems(binding: unknown, pointer: string, scope: Scope, depth = 0): ViewProblem[] {
  const unknown: ViewProblem[] = [{ code: 'VIEW_BINDING_UNKNOWN', pointer }];
  if (!isRecord(binding) || depth > 2) {
    return unknown;
  }
  if ('$route' in binding) {
    return onlyMembers(binding, ['$route']) && isName(binding.$route) ? [] : unknown;
  }
  if ('$state' in binding) {
    if (!onlyMembers(binding, ['$state']) || !isName(binding.$state)) {
      return unknown;
    }
    return Object.hasOwn(scope.state, binding.$state) ? [] : [{ code: 'VIEW_STATE_UNRESOLVED', pointer }];
  }
  if ('$source' in binding) {
    if (!onlyMembers(binding, ['$source', 'path']) || !isName(binding.$source) || !Array.isArray(binding.path)) {
      return unknown;
    }
    const segments = binding.path.flatMap((segment: unknown, index: number): ViewProblem[] => {
      const valid =
        (Number.isSafeInteger(segment) && (segment as number) >= 0) ||
        (typeof segment === 'string' &&
          segment.length >= 1 &&
          segment.length <= 100 &&
          !FORBIDDEN_NAMES.has(segment) &&
          !RESERVED.has(segment));
      return valid ? [] : [{ code: 'VIEW_BINDING_UNKNOWN', pointer: `${pointer}/path/${index}` }];
    });
    return Object.hasOwn(scope.sources, binding.$source)
      ? segments
      : [...segments, { code: 'VIEW_SOURCE_UNRESOLVED', pointer }];
  }
  if ('$message' in binding) {
    if (
      !onlyMembers(binding, ['$message', 'values']) ||
      typeof binding.$message !== 'string' ||
      binding.$message.length > 120 ||
      !MESSAGE_KEY.test(binding.$message)
    ) {
      return unknown;
    }
    return mapProblems(binding.values, `${pointer}/values`, scope, depth);
  }
  if ('$formula' in binding) {
    if (!onlyMembers(binding, ['$formula', 'inputs']) || typeof binding.$formula !== 'string') {
      return unknown;
    }
    return mapProblems(binding.inputs, `${pointer}/inputs`, scope, depth);
  }
  return unknown;
}

function mapProblems(map: unknown, pointer: string, scope: Scope, depth: number): ViewProblem[] {
  if (map === undefined) {
    return [];
  }
  if (!isRecord(map)) {
    return [{ code: 'VIEW_BINDING_UNKNOWN', pointer }];
  }
  return Object.entries(map).flatMap(([name, inner]) =>
    isName(name)
      ? plainBindingProblems(inner, `${pointer}/${name}`, scope, depth + 1)
      : [{ code: 'VIEW_BINDING_UNKNOWN', pointer: `${pointer}/${name}` }],
  );
}

/** The closed state dialect (spec p2/29 → Typed local state). */
function stateSchemaProblems(schema: unknown, pointer: string, depth = 0): ViewProblem[] {
  const refuse = (at: string): ViewProblem[] => [{ code: 'VIEW_STATE_SCHEMA', pointer: at }];
  if (!isRecord(schema) || depth > MAX_WALK_DEPTH) {
    return refuse(pointer);
  }
  const extra = Object.keys(schema).find((name) => !STATE_KEYWORDS.has(name));
  if (extra !== undefined) {
    return refuse(`${pointer}/${extra}`);
  }
  const type = schema.type;
  const types = Array.isArray(type) ? type : [type];
  const concrete = types.filter((name) => name !== 'null');
  if (
    !types.every((name) => typeof name === 'string' && STATE_TYPES.has(name)) ||
    types.length > 2 ||
    (types.length === 2 && concrete.length !== 1)
  ) {
    return refuse(`${pointer}/type`);
  }
  const problems: ViewProblem[] = [];
  const kind = concrete[0];
  if (kind === 'string' && typeof schema.maxLength !== 'number') {
    problems.push(...refuse(`${pointer}/maxLength`));
  }
  if (kind === 'integer') {
    for (const bound of ['minimum', 'maximum']) {
      const value = schema[bound];
      if (typeof value !== 'number' || !Number.isSafeInteger(value) || Math.abs(value) > MAX_SAFE) {
        problems.push(...refuse(`${pointer}/${bound}`));
      }
    }
  }
  if (kind === 'array') {
    if (typeof schema.maxItems !== 'number') {
      problems.push(...refuse(`${pointer}/maxItems`));
    }
    problems.push(...stateSchemaProblems(schema.items, `${pointer}/items`, depth + 1));
  }
  if (kind === 'object') {
    if (!isRecord(schema.properties)) {
      return [...problems, ...refuse(`${pointer}/properties`)];
    }
    if (schema.additionalProperties !== false) {
      problems.push(...refuse(`${pointer}/additionalProperties`));
    }
    for (const [name, inner] of Object.entries(schema.properties)) {
      if (!isField(name) || FORBIDDEN_NAMES.has(name)) {
        problems.push(...refuse(`${pointer}/properties/${name}`));
      } else {
        problems.push(...stateSchemaProblems(inner, `${pointer}/properties/${name}`, depth + 1));
      }
    }
    if (schema.required !== undefined) {
      const declared = schema.properties;
      if (!Array.isArray(schema.required) || schema.required.some((name) => !Object.hasOwn(declared, String(name)))) {
        problems.push(...refuse(`${pointer}/required`));
      }
    }
  }
  if (schema.pattern !== undefined) {
    try {
      new RegExp(String(schema.pattern), 'u');
    } catch {
      problems.push(...refuse(`${pointer}/pattern`));
    }
  }
  return problems;
}

function stateProblems(state: Readonly<Record<string, unknown>>): ViewProblem[] {
  return Object.entries(state).flatMap(([name, entry]): ViewProblem[] => {
    const pointer = `/state/${name}`;
    if (!isName(name)) {
      return [{ code: 'VIEW_INVALID', pointer }];
    }
    if (
      !isRecord(entry) ||
      !onlyMembers(entry, ['schema', 'default']) ||
      !('schema' in entry) ||
      !('default' in entry)
    ) {
      return [{ code: 'VIEW_STATE_SCHEMA', pointer }];
    }
    const schema = stateSchemaProblems(entry.schema, `${pointer}/schema`);
    if (schema.length > 0) {
      return schema;
    }
    const problem = valueProblem(entry.schema as ValueSchema, entry.default);
    return problem === null ? [] : [{ code: 'VIEW_STATE_DEFAULT', pointer: `${pointer}/default${problem}` }];
  });
}

function sourceProblems(sources: Readonly<Record<string, unknown>>, scope: Scope): ViewProblem[] {
  const problems: ViewProblem[] = [];
  for (const [name, source] of Object.entries(sources)) {
    const pointer = `/sources/${name}`;
    const invalid = (at: string): void => {
      problems.push({ code: 'VIEW_SOURCE_INVALID', pointer: at });
    };
    if (!isName(name) || !isRecord(source)) {
      invalid(pointer);
      continue;
    }
    if (source.kind !== 'query' && source.kind !== 'record') {
      invalid(`${pointer}/kind`);
      continue;
    }
    const members =
      source.kind === 'query'
        ? ['kind', 'collection', 'select', 'filter', 'sort', 'pageSize', 'activation']
        : ['kind', 'collection', 'id', 'select', 'activation'];
    if (!onlyMembers(source, members)) {
      invalid(pointer);
    }
    if (!isField(source.collection)) {
      invalid(`${pointer}/collection`);
    }
    if (!Array.isArray(source.select) || source.select.length > 100 || !source.select.every(isField)) {
      invalid(`${pointer}/select`);
    }
    if (source.activation !== undefined && source.activation !== 'control' && source.activation !== 'consumer') {
      invalid(`${pointer}/activation`);
    }
    if (source.kind === 'query') {
      if (
        !Number.isSafeInteger(source.pageSize) ||
        (source.pageSize as number) < 1 ||
        (source.pageSize as number) > 1000
      ) {
        invalid(`${pointer}/pageSize`);
      }
      if (source.sort !== undefined && !(Array.isArray(source.sort) && source.sort.length <= 8)) {
        invalid(`${pointer}/sort`);
      }
      if (source.filter !== undefined && !isRecord(source.filter)) {
        invalid(`${pointer}/filter`);
      }
      for (const [field, operations] of Object.entries(isRecord(source.filter) ? source.filter : {})) {
        if (!isField(field) || !isRecord(operations) || Object.keys(operations).length === 0) {
          invalid(`${pointer}/filter/${field}`);
        }
      }
    } else if (
      !(typeof source.id === 'string' && source.id.length >= 1 && source.id.length <= 100) &&
      !isBinding(source.id)
    ) {
      invalid(`${pointer}/id`);
    }
    for (const { value, pointer: at } of sourceInputs(source)) {
      if (isBinding(value)) {
        problems.push(...bindingProblems(value, `${pointer}${at}`, scope));
        const consumer = bindingRefs(value, `${pointer}${at}`).find(
          (ref) => ref.kind === 'source' && Object.hasOwn(sources, ref.name) && !isControl(sources[ref.name]),
        );
        if (isControl(source) && consumer !== undefined) {
          problems.push({ code: 'VIEW_CONTROL_DEPENDENCY', pointer: `${pointer}${at}` });
        }
      } else if (isRecord(value) || Array.isArray(value)) {
        invalid(`${pointer}${at}`);
      }
    }
  }
  if (sourceOrder(sources) === null) {
    problems.push({ code: 'VIEW_SOURCE_CYCLE', pointer: '/sources' });
  }
  return problems;
}

export function isControl(source: unknown): boolean {
  return isRecord(source) && source.activation === 'control';
}

function literalOrBinding(value: unknown, pointer: string, scope: Scope): ViewProblem[] {
  return isBinding(value) ? bindingProblems(value, pointer, scope) : [];
}

function isFlowLaunch(action: Readonly<Record<string, unknown>>): boolean {
  return action.adapter === 'flow' && action.operation === 'flow.launch';
}

/**
 * `flow.launch` names its flow literally (kn-dev spec p3/12 C13): a missing or bound `flow` is
 * `VIEW_ACTION_INVALID` at `input/flow`. Whether the name resolves is the server's check
 * (`VIEW_ACTION_UNRESOLVED`); the runtime's read fails closed on an unknown one.
 */
function flowLaunchProblems(action: Readonly<Record<string, unknown>>, pointer: string): ViewProblem[] {
  if (!isFlowLaunch(action)) {
    return [];
  }
  const flow = isRecord(action.input) ? action.input.flow : undefined;
  return typeof flow === 'string' && flow !== ''
    ? []
    : [{ code: 'VIEW_ACTION_INVALID', pointer: `${pointer}/input/flow` }];
}

function actionProblems(
  actions: Readonly<Record<string, unknown>>,
  scope: Scope,
  nodeIds: ReadonlySet<string>,
): ViewProblem[] {
  const problems: ViewProblem[] = [];
  for (const [name, action] of Object.entries(actions)) {
    const pointer = `/actions/${name}`;
    const invalid = (): void => {
      problems.push({ code: 'VIEW_ACTION_INVALID', pointer });
    };
    if (!isName(name) || !isRecord(action)) {
      invalid();
      continue;
    }
    switch (action.kind) {
      case 'navigate':
        if (
          !onlyMembers(action, ['kind', 'routeId', 'params']) ||
          typeof action.routeId !== 'string' ||
          !KEY.test(action.routeId)
        ) {
          invalid();
        }
        for (const [param, value] of Object.entries(isRecord(action.params) ? action.params : {})) {
          problems.push(...literalOrBinding(value, `${pointer}/params/${param}`, scope));
        }
        break;
      case 'setState': {
        if (!onlyMembers(action, ['kind', 'name', 'value']) || !isName(action.name) || !('value' in action)) {
          invalid();
          break;
        }
        const entry = Object.hasOwn(scope.state, action.name) ? scope.state[action.name] : undefined;
        if (!isRecord(entry)) {
          problems.push({ code: 'VIEW_STATE_UNRESOLVED', pointer: `${pointer}/name` });
        } else if (isBinding(action.value)) {
          problems.push(...bindingProblems(action.value, `${pointer}/value`, scope));
        } else if (isRecord(entry.schema) && valueProblem(entry.schema as ValueSchema, action.value) !== null) {
          problems.push({ code: 'VIEW_STATE_ASSIGNMENT', pointer: `${pointer}/value` });
        }
        break;
      }
      case 'openDialog':
      case 'closeDialog':
      case 'submitForm':
        if (!onlyMembers(action, ['kind', 'nodeId']) || typeof action.nodeId !== 'string') {
          invalid();
        } else if (!nodeIds.has(action.nodeId)) {
          problems.push({ code: 'VIEW_ACTION_UNRESOLVED', pointer: `${pointer}/nodeId` });
        }
        break;
      case 'toast':
        if (
          !onlyMembers(action, ['kind', 'message', 'severity']) ||
          !['info', 'success', 'warning', 'error'].includes(String(action.severity))
        ) {
          invalid();
        }
        problems.push(...literalOrBinding(action.message, `${pointer}/message`, scope));
        break;
      case 'invoke':
        if (
          !onlyMembers(action, ['kind', 'adapter', 'operation', 'input']) ||
          !['module', 'service', 'flow'].includes(String(action.adapter)) ||
          typeof action.operation !== 'string' ||
          !KEY.test(action.operation)
        ) {
          invalid();
        }
        problems.push(...flowLaunchProblems(action, pointer));
        for (const [input, value] of Object.entries(isRecord(action.input) ? action.input : {})) {
          if (!(isFlowLaunch(action) && input === 'flow')) {
            problems.push(...literalOrBinding(value, `${pointer}/input/${input}`, scope));
          }
        }
        break;
      default:
        invalid();
    }
  }
  return problems;
}

/** Each node with its pointer and depth; a node deeper than the walk bound is reported, not entered. */
export function* walkNodes(
  nodes: unknown,
  pointer = '/nodes',
  depth = 1,
): Generator<{ readonly node: unknown; readonly pointer: string; readonly depth: number }> {
  if (!Array.isArray(nodes)) {
    return;
  }
  for (const [index, node] of nodes.entries()) {
    const at = `${pointer}/${index}`;
    yield { node, pointer: at, depth };
    if (depth < MAX_WALK_DEPTH && isRecord(node) && isRecord(node.slots)) {
      for (const [slot, children] of Object.entries(node.slots)) {
        yield* walkNodes(children, `${at}/slots/${slot}`, depth + 1);
      }
    }
  }
}

function nodeProblems(definition: Readonly<Record<string, unknown>>, scope: Scope, seen: Set<string>): ViewProblem[] {
  const problems: ViewProblem[] = [];
  const actions = isRecord(definition.actions) ? definition.actions : {};
  for (const { node, pointer } of walkNodes(definition.nodes)) {
    if (!isRecord(node) || (node.kind !== 'component' && node.kind !== 'text')) {
      problems.push({ code: 'VIEW_INVALID', pointer: `${pointer}/kind` });
      continue;
    }
    const members =
      node.kind === 'component'
        ? ['kind', 'id', 'type', 'componentVersion', 'visible', 'props', 'slots', 'events']
        : ['kind', 'id', 'visible', 'value'];
    if (!onlyMembers(node, members)) {
      problems.push({ code: 'VIEW_INVALID', pointer });
    }
    if (typeof node.id !== 'string' || !NODE_ID.test(node.id)) {
      problems.push({ code: 'VIEW_INVALID', pointer: `${pointer}/id` });
    } else if (seen.has(node.id)) {
      problems.push({ code: 'VIEW_NODE_DUPLICATE', pointer: `${pointer}/id` });
    } else {
      seen.add(node.id);
    }
    if (node.visible !== undefined && typeof node.visible !== 'boolean') {
      const at = `${pointer}/visible`;
      problems.push(...bindingProblems(node.visible, at, scope));
      const consumer = bindingRefs(node.visible, at).some(
        (ref) => ref.kind === 'source' && Object.hasOwn(scope.sources, ref.name) && !isControl(scope.sources[ref.name]),
      );
      if (consumer) {
        problems.push({ code: 'VIEW_VISIBILITY_SOURCE_MODE', pointer: at });
      }
    }
    if (node.kind === 'text') {
      if (typeof node.value !== 'string') {
        problems.push(...bindingProblems(node.value, `${pointer}/value`, scope));
      }
      continue;
    }
    if (typeof node.type !== 'string' || !KEY.test(node.type)) {
      problems.push({ code: 'VIEW_INVALID', pointer: `${pointer}/type` });
    }
    if (typeof node.componentVersion !== 'string' || !VERSION.test(node.componentVersion)) {
      problems.push({ code: 'VIEW_INVALID', pointer: `${pointer}/componentVersion` });
    }
    if (!isRecord(node.props) || !isRecord(node.slots) || !isRecord(node.events)) {
      problems.push({ code: 'VIEW_INVALID', pointer });
      continue;
    }
    for (const [name, value] of Object.entries(node.props)) {
      if (!isName(name)) {
        problems.push({ code: 'VIEW_INVALID', pointer: `${pointer}/props/${name}` });
      }
      problems.push(...bindingsInProps(value, `${pointer}/props/${name}`, scope));
    }
    for (const [event, list] of Object.entries(node.events)) {
      if (!Array.isArray(list)) {
        problems.push({ code: 'VIEW_INVALID', pointer: `${pointer}/events/${event}` });
        continue;
      }
      for (const [index, action] of list.entries()) {
        if (typeof action !== 'string' || !Object.hasOwn(actions, action)) {
          problems.push({ code: 'VIEW_ACTION_UNRESOLVED', pointer: `${pointer}/events/${event}/${index}` });
        }
      }
    }
  }
  return problems;
}

function bindingsInProps(value: unknown, pointer: string, scope: Scope, depth = 0): ViewProblem[] {
  if (depth > MAX_WALK_DEPTH) {
    return [{ code: 'VIEW_INVALID', pointer }];
  }
  if (isUserToken(value)) {
    // Not a binding: the component contract decides where it may stand (contractProblems).
    return [];
  }
  if (isBinding(value)) {
    return bindingProblems(value, pointer, scope);
  }
  if (Array.isArray(value)) {
    return value.flatMap((item, index) => bindingsInProps(item, `${pointer}/${index}`, scope, depth + 1));
  }
  if (isRecord(value)) {
    return Object.entries(value).flatMap(([name, item]) =>
      FORBIDDEN_NAMES.has(name) || RESERVED.has(name)
        ? [{ code: 'VIEW_INVALID', pointer: `${pointer}/${name}` }]
        : bindingsInProps(item, `${pointer}/${name}`, scope, depth + 1),
    );
  }
  return [];
}

/**
 * What makes a definition unusable as a whole: its closed form, unique ids, typed state, sources,
 * actions and dependency graph. Any problem refuses the view: the runtime renders no half-valid
 * tree (spec p2/29 R6).
 */
export function structureProblems(definition: unknown): ViewProblem[] {
  if (!isRecord(definition)) {
    return [{ code: 'VIEW_INVALID', pointer: '' }];
  }
  if (definition.schemaVersion !== 1) {
    return [{ code: 'VIEW_CONTRACT_UNSUPPORTED', pointer: '/schemaVersion' }];
  }
  if (!onlyMembers(definition, ['schemaVersion', 'state', 'sources', 'actions', 'nodes'])) {
    return [{ code: 'VIEW_INVALID', pointer: '' }];
  }
  const { state, sources, actions, nodes } = definition;
  if (!isRecord(state) || !isRecord(sources) || !isRecord(actions) || !Array.isArray(nodes)) {
    return [{ code: 'VIEW_INVALID', pointer: '' }];
  }
  const scope: Scope = { state, sources };
  const ids = new Set<string>();
  const problems = nodeProblems(definition, scope, ids);
  return [
    ...problems,
    ...stateProblems(state),
    ...sourceProblems(sources, scope),
    ...actionProblems(actions, scope, ids),
  ];
}

function major(version: string): string {
  return version.split('.')[0] ?? '';
}

/** Whether a node of `componentVersion` may render with `contract` (spec p2/29 Q3: the same major only). */
export function compatible(contract: ViewComponentContract, componentVersion: unknown): boolean {
  return typeof componentVersion === 'string' && major(componentVersion) === major(contract.version);
}

function propBindingProblems(schema: ValueSchema, value: unknown, pointer: string): ViewProblem[] {
  if (isUserToken(value)) {
    // A literal, not a binding (kn-dev spec p3/12 D4): the prop's schema decides (VIEW_PROP_INVALID).
    return [];
  }
  if (isBinding(value)) {
    return schema['x-kn-bindable'] === true ? [] : [{ code: 'VIEW_BINDING_POSITION', pointer }];
  }
  if (Array.isArray(value) && schema.items !== undefined) {
    const items = schema.items;
    return value.flatMap((item, index) => propBindingProblems(items, item, `${pointer}/${index}`));
  }
  if (isRecord(value)) {
    return Object.entries(value).flatMap(([name, member]) => {
      const inner =
        schema.properties?.[name] ?? (isRecord(schema.additionalProperties) ? schema.additionalProperties : null);
      return inner === null ? [] : propBindingProblems(inner as ValueSchema, member, `${pointer}/${name}`);
    });
  }
  return [];
}

/** A value with every binding removed: what can be checked before any binding resolves. */
function hasBinding(value: unknown): boolean {
  if (isUserToken(value)) {
    return false;
  }
  if (isBinding(value)) {
    return true;
  }
  if (Array.isArray(value)) {
    return value.some(hasBinding);
  }
  return isRecord(value) && Object.values(value).some(hasBinding);
}

/** What one node breaks of its component's contract: props, slots and events. */
export function contractProblems(
  node: Readonly<Record<string, unknown>>,
  contract: ViewComponentContract,
  pointer: string,
): ViewProblem[] {
  const problems: ViewProblem[] = [];
  const props = isRecord(node.props) ? node.props : {};
  const declared = contract.props.properties ?? {};
  for (const name of contract.props.required ?? []) {
    if (!Object.hasOwn(props, name)) {
      problems.push({ code: 'VIEW_PROP_REQUIRED', pointer: `${pointer}/props/${name}` });
    }
  }
  for (const [name, value] of Object.entries(props)) {
    const at = `${pointer}/props/${name}`;
    const schema = Object.hasOwn(declared, name) ? declared[name] : undefined;
    if (schema === undefined) {
      problems.push({ code: 'VIEW_PROP_UNKNOWN', pointer: at });
      continue;
    }
    const bindings = propBindingProblems(schema, value, at);
    problems.push(...bindings);
    if (bindings.length === 0 && !hasBinding(value) && valueProblem(schema, value) !== null) {
      problems.push({ code: 'VIEW_PROP_INVALID', pointer: at });
    }
  }
  const slots = isRecord(node.slots) ? node.slots : {};
  for (const [name, children] of Object.entries(slots)) {
    const slot = contract.slots.find((item) => item.name === name);
    if (slot === undefined) {
      problems.push({ code: 'VIEW_SLOT_UNKNOWN', pointer: `${pointer}/slots/${name}` });
    } else if (!slot.multiple && Array.isArray(children) && children.length > 1) {
      problems.push({ code: 'VIEW_SLOT_INVALID', pointer: `${pointer}/slots/${name}` });
    }
  }
  for (const name of Object.keys(isRecord(node.events) ? node.events : {})) {
    if (!contract.events.includes(name)) {
      problems.push({ code: 'VIEW_EVENT_UNKNOWN', pointer: `${pointer}/events/${name}` });
    }
  }
  return problems;
}

/**
 * Every node against the catalog, as the server's validator reports it. The runtime applies these
 * node by node instead (a placeholder or a node-local error, spec p2/29 R7): skew must not take a
 * page down.
 */
export function catalogProblems(
  definition: unknown,
  contractOf: (key: string) => ViewComponentContract | undefined,
): ViewProblem[] {
  if (!isRecord(definition)) {
    return [];
  }
  const problems: ViewProblem[] = [];
  for (const { node, pointer } of walkNodes(definition.nodes)) {
    if (!isRecord(node) || node.kind !== 'component' || typeof node.type !== 'string') {
      continue;
    }
    const contract = contractOf(node.type);
    if (contract === undefined) {
      problems.push({ code: 'VIEW_COMPONENT_UNKNOWN', pointer: `${pointer}/type` });
    } else if (!compatible(contract, node.componentVersion)) {
      problems.push({ code: 'VIEW_COMPONENT_VERSION', pointer: `${pointer}/componentVersion` });
    } else {
      problems.push(...contractProblems(node, contract, pointer));
    }
  }
  return problems;
}

function bindingDepthProblems(value: unknown, pointer: string, limit: number, depth = 0): ViewProblem[] {
  if (depth > MAX_WALK_DEPTH) {
    return [{ code: 'VIEW_LIMIT_EXCEEDED', pointer }];
  }
  if (Array.isArray(value)) {
    return value.flatMap((item, index) => bindingDepthProblems(item, `${pointer}/${index}`, limit, depth + 1));
  }
  if (!isRecord(value)) {
    return [];
  }
  if (Array.isArray(value.path) && typeof value.$source === 'string' && value.path.length > limit) {
    return [{ code: 'VIEW_LIMIT_EXCEEDED', pointer: `${pointer}/path` }];
  }
  return Object.entries(value).flatMap(([name, item]) =>
    bindingDepthProblems(item, `${pointer}/${name}`, limit, depth + 1),
  );
}

/** UTF-8 bytes of a definition's JSON. */
export function definitionBytes(definition: unknown): number {
  return new TextEncoder().encode(JSON.stringify(definition) ?? '').length;
}

/**
 * The effective limits, enforced again on what the runtime receives (spec p2/29 R17): over-limit
 * data is refused, never truncated. `limits` are the render document's.
 */
export function limitProblems(definition: unknown, limits: ViewRenderDocumentEffectiveLimits): ViewProblem[] {
  if (!isRecord(definition)) {
    return [];
  }
  const over = (pointer: string): ViewProblem => ({ code: 'VIEW_LIMIT_EXCEEDED', pointer });
  const problems: ViewProblem[] = [];
  if (definitionBytes(definition) > limits.maxBytes) {
    problems.push(over(''));
  }
  let count = 0;
  let deepest = 0;
  for (const { node, pointer, depth } of walkNodes(definition.nodes)) {
    count += 1;
    deepest = Math.max(deepest, depth);
    if (depth > limits.maxDepth) {
      problems.push(over(pointer));
      break;
    }
    if (isRecord(node) && isRecord(node.events)) {
      for (const [event, list] of Object.entries(node.events)) {
        if (Array.isArray(list) && list.length > limits.maxActionsPerEvent) {
          problems.push(over(`${pointer}/events/${event}`));
        }
      }
    }
  }
  if (count > limits.maxNodes) {
    problems.push(over('/nodes'));
  }
  const sources = isRecord(definition.sources) ? definition.sources : {};
  if (Object.keys(sources).length > limits.maxSources) {
    problems.push(over('/sources'));
  }
  for (const [name, source] of Object.entries(sources)) {
    if (isRecord(source) && typeof source.pageSize === 'number' && source.pageSize > limits.maxSourcePageSize) {
      problems.push(over(`/sources/${name}/pageSize`));
    }
  }
  const actions = isRecord(definition.actions) ? definition.actions : {};
  if (Object.keys(actions).length > limits.maxActions) {
    problems.push(over('/actions'));
  }
  problems.push(...bindingDepthProblems(definition, '', limits.maxBindingSegments));
  return problems;
}
