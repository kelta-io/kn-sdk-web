/**
 * The client half of validation rules (spec p2/26 → Client evaluation): a form's early answer.
 * The server evaluates every rule regardless, so anything that stops a rule here (the engine not
 * loading, a compile failure, an evaluation failure) skips that rule and leaves the decision to
 * the server. `@kn/formula` loads only for a form whose definition lists rules.
 */

import type { FormulaFieldSchema, FormulaValue, FormulaValues } from '@kn/formula';
import type { CollectionSchema, CollectionSchemaField } from '@kn/sdk';
import type { FieldTypeEntry } from '@kn/sdk/react';
import { type FormulaLoader, loadSharedFormula } from './view-runtime/formula.ts';

export type ClientRule = NonNullable<CollectionSchema['validationRules']>[number];

export interface RuleFailure {
  readonly rule: string;
  readonly message: string;
  readonly field: string | null;
  readonly severity: ClientRule['severity'];
}

type StorageTypeOf = (field: CollectionSchemaField) => FieldTypeEntry['storageType'];
type FormulaType = FormulaFieldSchema[string]['type'];

function formulaType(field: CollectionSchemaField, storageTypeOf: StorageTypeOf): FormulaType {
  if (field.returnType !== undefined && field.returnType !== null) {
    return field.returnType;
  }
  switch (storageTypeOf(field)) {
    case 'integer':
    case 'float':
    case 'decimal':
      return 'NUMBER';
    case 'boolean':
      return 'BOOLEAN';
    case 'date':
      return 'DATE';
    case 'datetime':
      return 'DATETIME';
    case 'json':
    case 'bytes':
    case 'vector':
      return 'JSON';
    default:
      return 'TEXT';
  }
}

function formulaSchema(fields: readonly CollectionSchemaField[], storageTypeOf: StorageTypeOf): FormulaFieldSchema {
  return Object.fromEntries(
    fields.map((field) => [field.name, { type: formulaType(field, storageTypeOf), nullable: true }]),
  );
}

export interface RuleCheck {
  readonly schema: CollectionSchema;
  /** The record as stage 8a would see it: an update's loaded record merged with the form. */
  readonly values: Readonly<Record<string, unknown>>;
  readonly create: boolean;
  readonly storageTypeOf: StorageTypeOf;
  readonly load?: FormulaLoader;
  /** The browser's clock; a test sets it. */
  readonly now?: () => Date;
}

/** The rules of `check.schema` that fail for `check.values`, `ERROR` and `WARNING` alike. */
export async function failedClientRules(check: RuleCheck): Promise<readonly RuleFailure[]> {
  const applying = (check.schema.validationRules ?? []).filter(
    (rule) => rule.evaluateOn === 'CREATE_AND_UPDATE' || rule.evaluateOn === (check.create ? 'CREATE' : 'UPDATE'),
  );
  const zone = check.schema.formulaTimeZone;
  if (applying.length === 0 || zone === undefined) {
    return [];
  }
  const load = check.load ?? loadSharedFormula;
  let engine: Awaited<ReturnType<FormulaLoader>>;
  try {
    engine = await load();
  } catch {
    return [];
  }
  const fieldSchema = formulaSchema(check.schema.fields, check.storageTypeOf);
  const environment = { now: (check.now?.() ?? new Date()).toISOString(), tz: zone };
  const values = check.values as FormulaValues;
  const failures: RuleFailure[] = [];
  for (const rule of applying) {
    let result: FormulaValue;
    try {
      const compiled = engine.compile(rule.errorConditionFormula, fieldSchema);
      try {
        result = engine.evaluate(compiled, values, environment);
      } finally {
        compiled.dispose();
      }
    } catch {
      continue;
    }
    if (result === true) {
      failures.push({
        rule: rule.name,
        message: rule.errorMessage,
        field: rule.errorField,
        severity: rule.severity,
      });
    }
  }
  return failures;
}
