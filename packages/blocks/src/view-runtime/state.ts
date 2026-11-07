/**
 * Typed page-local state (spec p2/29 → Typed local state): schemas and declarations are frozen for
 * one mounted view version, and `replace` swaps one whole value or nothing.
 */
import type { ViewDefinition } from '@kn/sdk';
import { deepFreeze, jsonCopy, type ValueSchema, valueProblem } from './values.ts';

export interface ViewState {
  /** The frozen current values. */
  values(): Readonly<Record<string, unknown>>;
  declared(name: string): boolean;
  schemaOf(name: string): ValueSchema | undefined;
  /** Validates and commits, atomically; `false` leaves the old value in place. */
  replace(name: string, value: unknown): boolean;
}

export function createViewState(entries: ViewDefinition['state']): ViewState {
  const schemas = new Map<string, ValueSchema>(
    Object.entries(entries).map(([name, entry]) => [name, deepFreeze(jsonCopy(entry.schema as ValueSchema))]),
  );
  let values: Readonly<Record<string, unknown>> = deepFreeze(
    Object.fromEntries(Object.entries(entries).map(([name, entry]) => [name, jsonCopy(entry.default)])),
  );
  return {
    values: () => values,
    declared: (name) => schemas.has(name),
    schemaOf: (name) => schemas.get(name),
    replace(name, value) {
      const schema = schemas.get(name);
      if (schema === undefined || value === undefined || valueProblem(schema, value) !== null) {
        return false;
      }
      values = deepFreeze({ ...values, [name]: jsonCopy(value) });
      return true;
    },
  };
}
