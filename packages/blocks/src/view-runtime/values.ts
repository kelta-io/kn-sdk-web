/**
 * Plain-value helpers of the view runtime (spec p2/29 → Typed local state): a closed JSON Schema
 * subset checker shared by state and props, deep freezing and canonical keys. Nothing here reads
 * an inherited property or runs code from a value.
 */

/** The subset of JSON Schema the state dialect and the props dialect both use. */
export interface ValueSchema {
  readonly type?: string | readonly string[];
  readonly enum?: readonly unknown[];
  readonly const?: unknown;
  readonly maxLength?: number;
  readonly minLength?: number;
  readonly pattern?: string;
  readonly minimum?: number;
  readonly maximum?: number;
  readonly items?: ValueSchema;
  readonly maxItems?: number;
  readonly minItems?: number;
  readonly properties?: Readonly<Record<string, ValueSchema>>;
  readonly required?: readonly string[];
  readonly additionalProperties?: boolean | ValueSchema;
  readonly anyOf?: readonly ValueSchema[];
  readonly default?: unknown;
  readonly 'x-kn-bindable'?: boolean;
}

/** Names a binding, a path or a named map may never use (spec p2/29 → Typed local state). */
export const FORBIDDEN_NAMES: ReadonlySet<string> = new Set(['__proto__', 'prototype', 'constructor']);

export function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** An own data member, or undefined: never the prototype chain, never an accessor's result. */
export function ownValue(value: unknown, key: string | number): unknown {
  if (value === null || typeof value !== 'object') {
    return undefined;
  }
  const name = String(key);
  if (FORBIDDEN_NAMES.has(name)) {
    return undefined;
  }
  const descriptor = Object.getOwnPropertyDescriptor(value, name);
  return descriptor !== undefined && 'value' in descriptor ? descriptor.value : undefined;
}

function matchesType(type: string, value: unknown): boolean {
  switch (type) {
    case 'string':
      return typeof value === 'string';
    case 'boolean':
      return typeof value === 'boolean';
    case 'integer':
      return Number.isSafeInteger(value);
    case 'number':
      return typeof value === 'number' && Number.isFinite(value);
    case 'null':
      return value === null;
    case 'array':
      return Array.isArray(value);
    case 'object':
      return isRecord(value);
    default:
      return false;
  }
}

function sameJson(a: unknown, b: unknown): boolean {
  return canonical(a) === canonical(b);
}

/** JSON Schema counts a string by code point, not by UTF-16 unit. */
function length(value: string): number {
  let count = 0;
  for (const _ of value) {
    count += 1;
  }
  return count;
}

function patternMatches(pattern: string, value: string): boolean {
  try {
    return new RegExp(pattern, 'u').test(value);
  } catch {
    return false;
  }
}

/**
 * The first place `value` breaks `schema`, as a pointer relative to the value (`''` is the value
 * itself), or null when it conforms.
 */
export function valueProblem(schema: ValueSchema, value: unknown, pointer = ''): string | null {
  if (schema.anyOf !== undefined) {
    return schema.anyOf.some((option) => valueProblem(option, value) === null) ? null : pointer;
  }
  if (schema.type !== undefined) {
    const types = typeof schema.type === 'string' ? [schema.type] : schema.type;
    if (!types.some((type) => matchesType(type, value))) {
      return pointer;
    }
  }
  if (schema.enum !== undefined && !schema.enum.some((option) => sameJson(option, value))) {
    return pointer;
  }
  if ('const' in schema && !sameJson(schema.const, value)) {
    return pointer;
  }
  if (typeof value === 'string') {
    const size = length(value);
    if (
      (schema.maxLength !== undefined && size > schema.maxLength) ||
      (schema.minLength !== undefined && size < schema.minLength) ||
      (schema.pattern !== undefined && !patternMatches(schema.pattern, value))
    ) {
      return pointer;
    }
  }
  if (typeof value === 'number') {
    if (
      (schema.minimum !== undefined && value < schema.minimum) ||
      (schema.maximum !== undefined && value > schema.maximum)
    ) {
      return pointer;
    }
  }
  if (Array.isArray(value)) {
    if (
      (schema.maxItems !== undefined && value.length > schema.maxItems) ||
      (schema.minItems !== undefined && value.length < schema.minItems)
    ) {
      return pointer;
    }
    if (schema.items !== undefined) {
      for (const [index, item] of value.entries()) {
        const problem = valueProblem(schema.items, item, `${pointer}/${index}`);
        if (problem !== null) {
          return problem;
        }
      }
    }
  }
  if (isRecord(value)) {
    for (const name of schema.required ?? []) {
      if (!Object.hasOwn(value, name)) {
        return `${pointer}/${name}`;
      }
    }
    for (const [name, member] of Object.entries(value)) {
      const declared = schema.properties === undefined ? undefined : ownValue(schema.properties, name);
      if (declared !== undefined) {
        const problem = valueProblem(declared as ValueSchema, member, `${pointer}/${name}`);
        if (problem !== null) {
          return problem;
        }
      } else if (schema.additionalProperties === false) {
        return `${pointer}/${name}`;
      } else if (isRecord(schema.additionalProperties)) {
        const problem = valueProblem(schema.additionalProperties, member, `${pointer}/${name}`);
        if (problem !== null) {
          return problem;
        }
      }
    }
  }
  return null;
}

/** Freezes `value` at every level and returns it. */
export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const member of Object.values(value)) {
      deepFreeze(member);
    }
  }
  return value;
}

/** A copy through JSON: state and results never share a reference with their source. */
export function jsonCopy<T>(value: T): T {
  return value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T);
}

/** JSON with object keys sorted at every level: the dedupe key of a read. */
export function canonical(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(canonical).join(',')}]`;
  }
  if (isRecord(value)) {
    const keys = Object.keys(value).sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}
