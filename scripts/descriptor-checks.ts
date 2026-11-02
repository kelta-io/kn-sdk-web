/**
 * The descriptor checks of spec p2/09 → kn-sdk-web (K1–K3, K6), shared by each package's
 * `src/descriptors/descriptors.test.ts`. K4 (rendered test ids) lives in the tests, K5 in
 * `scripts/catalog.test.ts`, K7 in `scripts/check-harness.ts` and Biome, K8 in
 * `scripts/catalog-versions.ts`.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Ajv2020 } from 'ajv/dist/2020.js';
import ts from 'typescript';
import type { ComponentDescriptor } from '../packages/sdk/src/protocol.ts';

const root = `${join(import.meta.dirname, '..')}/`;
const schemas = `${root}packages/sdk/src/schemas/`;

// ---------------------------------------------------------------------------------------------
// K1: exported components

/**
 * A PascalCase export (not an ALL_CAPS constant) that is a function or a React exotic component
 * (memo, forwardRef, …).
 */
export function isComponentExport(name: string, value: unknown): boolean {
  if (!/^[A-Z]/.test(name) || /^[A-Z0-9_]+$/.test(name)) {
    return false;
  }
  return typeof value === 'function' || (typeof value === 'object' && value !== null && '$$typeof' in value);
}

export function componentExports(module: Readonly<Record<string, unknown>>): string[] {
  return Object.entries(module)
    .filter(([name, value]) => isComponentExport(name, value))
    .map(([name]) => name)
    .sort();
}

/** `RecordList` → `record-list`, `I18nProvider` → `i18n-provider` (kn-dev's acceptance rule). */
export function kebab(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1-$2')
    .toLowerCase();
}

// ---------------------------------------------------------------------------------------------
// K2: component.v1

const readSchema = (name: string): Record<string, unknown> =>
  JSON.parse(readFileSync(`${schemas}${name}`, 'utf8')) as Record<string, unknown>;

/** A validator for `component.v1` (vendored with `protocol.ts`), errors as `path message`. */
export function componentValidator(): (descriptor: unknown) => string[] {
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  ajv.addSchema(readSchema('config-type-schema.v1.schema.json'));
  const validate = ajv.compile(readSchema('component.v1.schema.json'));
  return (descriptor) =>
    validate(descriptor) ? [] : (validate.errors ?? []).map((error) => `${error.instancePath} ${error.message ?? ''}`);
}

// ---------------------------------------------------------------------------------------------
// K3: descriptor and TypeScript agree

/** Props a component may declare that are never descriptor props: DOM pass-through and the test id. */
const PASS_THROUGH = new Set(['testId', 'className', 'style', 'id', 'ref']);

export interface PropsAgreementOptions {
  /** The package's runtime entry, `packages/<name>/src/index.ts`. */
  readonly entry: string;
  readonly descriptors: readonly ComponentDescriptor[];
  /**
   * Own props that are code only, by component key, each with its reason: a value no metadata
   * can hold that is neither an event nor a slot (a data source, a port of the shell).
   */
  readonly codeOnly: Readonly<Record<string, Readonly<Record<string, string>>>>;
}

function program(entry: string): ts.Program {
  const config = ts.readConfigFile(`${root}tsconfig.json`, (path) => ts.sys.readFile(path));
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, root);
  return ts.createProgram([entry], { ...parsed.options, noEmit: true });
}

function isOwn(symbol: ts.Symbol): boolean {
  const declarations = symbol.declarations ?? [];
  return (
    declarations.length > 0 &&
    declarations.every((declaration) => !declaration.getSourceFile().fileName.includes('/node_modules/'))
  );
}

function isOptional(symbol: ts.Symbol): boolean {
  return (symbol.flags & ts.SymbolFlags.Optional) !== 0;
}

function jsonType(checker: ts.TypeChecker, value: unknown): ts.Type | null {
  switch (typeof value) {
    case 'string':
      return checker.getStringLiteralType(value);
    case 'number':
      return checker.getNumberLiteralType(value);
    case 'boolean':
      return checker.getBooleanType();
    default:
      return value === null ? checker.getNullType() : null;
  }
}

/** Why a value valid for `prop` would not fit the TypeScript prop type, or null. */
function incompatibility(checker: ts.TypeChecker, target: ts.Type, prop: Record<string, unknown>): string | null {
  const fits = (source: ts.Type): boolean => checker.isTypeAssignableTo(source, target);
  const values = Array.isArray(prop.enum) ? prop.enum : 'const' in prop ? [prop.const] : null;
  if (values !== null) {
    const bad = values.filter((value) => {
      const type = jsonType(checker, value);
      return type !== null && !fits(type);
    });
    return bad.length === 0 ? null : `values ${JSON.stringify(bad)} do not fit ${checker.typeToString(target)}`;
  }
  if (prop.type === undefined) {
    return null;
  }
  const nonNull = checker.getNonNullableType(target);
  for (const type of Array.isArray(prop.type) ? prop.type.map(String) : [String(prop.type)]) {
    const ok =
      type === 'string'
        ? fits(checker.getStringType())
        : type === 'integer' || type === 'number'
          ? fits(checker.getNumberType())
          : type === 'boolean'
            ? fits(checker.getBooleanType())
            : type === 'null'
              ? fits(checker.getNullType())
              : type === 'array'
                ? checker.isArrayLikeType(nonNull)
                : (nonNull.flags & (ts.TypeFlags.StringLike | ts.TypeFlags.NumberLike | ts.TypeFlags.BooleanLike)) ===
                  0;
    if (!ok) {
      return `type ${type} does not fit ${checker.typeToString(target)}`;
    }
  }
  return null;
}

/** Every disagreement between the descriptors and the components' TypeScript props. */
export function propsAgreement({ entry, descriptors, codeOnly }: PropsAgreementOptions): string[] {
  const built = program(entry);
  const checker = built.getTypeChecker();
  const source = built.getSourceFile(entry);
  const moduleSymbol = source === undefined ? undefined : checker.getSymbolAtLocation(source);
  if (moduleSymbol === undefined) {
    return [`cannot read ${entry}`];
  }
  const exports = new Map(checker.getExportsOfModule(moduleSymbol).map((symbol) => [symbol.name, symbol]));
  const problems: string[] = [];
  for (const descriptor of descriptors) {
    const key = descriptor.key;
    const name = descriptor.codeExport?.name ?? '';
    let symbol = exports.get(name);
    if (symbol === undefined) {
      problems.push(`${key}: ${name} is not exported`);
      continue;
    }
    if ((symbol.flags & ts.SymbolFlags.Alias) !== 0) {
      symbol = checker.getAliasedSymbol(symbol);
    }
    const signature = checker.getTypeOfSymbol(symbol).getCallSignatures()[0];
    const parameter = signature?.getParameters()[0];
    const propsType = parameter === undefined ? undefined : checker.getTypeOfSymbol(parameter);
    const members = new Map((propsType?.getProperties() ?? []).map((member) => [member.name, member]));
    const typeOf = (member: ts.Symbol): ts.Type => checker.getTypeOfSymbol(member);

    const schemaProps = (descriptor.propsSchema.properties ?? {}) as Record<string, Record<string, unknown>>;
    const required = new Set(descriptor.propsSchema.required ?? []);
    for (const [prop, schema] of Object.entries(schemaProps)) {
      const member = members.get(prop);
      if (member === undefined) {
        problems.push(`${key}: prop ${prop} is not a prop of ${name}`);
        continue;
      }
      const why = incompatibility(checker, typeOf(member), schema);
      if (why !== null) {
        problems.push(`${key}: prop ${prop}: ${why}`);
      }
      if (!isOptional(member) && !required.has(prop)) {
        problems.push(`${key}: prop ${prop} is required by ${name} but not by the descriptor`);
      }
      if (isOptional(member) && required.has(prop)) {
        problems.push(`${key}: prop ${prop} is required by the descriptor but optional on ${name}`);
      }
    }
    const callbacks = new Set(
      descriptor.events.map((event) => `on${event.name[0]?.toUpperCase()}${event.name.slice(1)}`),
    );
    for (const callback of callbacks) {
      if (!members.has(callback)) {
        problems.push(`${key}: event callback ${callback} is not a prop of ${name}`);
      }
    }
    const slots = new Set(descriptor.slots.map((slot) => slot.name));
    for (const slot of slots) {
      if (!members.has(slot)) {
        problems.push(`${key}: slot ${slot} is not a prop of ${name}`);
      }
    }
    const allowed = codeOnly[key] ?? {};
    for (const [prop, member] of members) {
      if (!isOwn(member) || PASS_THROUGH.has(prop) || prop.includes('-')) {
        continue;
      }
      if (!(prop in schemaProps) && !callbacks.has(prop) && !slots.has(prop) && !(prop in allowed)) {
        problems.push(`${key}: ${name} declares ${prop}, which is no prop, event or slot of the descriptor`);
      }
    }
    for (const prop of Object.keys(allowed)) {
      if (!members.has(prop)) {
        problems.push(`${key}: code-only prop ${prop} is not a prop of ${name}`);
      }
    }
  }
  return problems;
}

// ---------------------------------------------------------------------------------------------
// K6: stories read a11y from the descriptors

/** The `meta.components` keys of a story module's default export. */
export function storyComponents(module: Readonly<Record<string, unknown>>): string[] | null {
  const meta = (module.default as { meta?: { components?: unknown } } | undefined)?.meta;
  return Array.isArray(meta?.components) ? meta.components.map(String) : null;
}

/** Hand-written keyboard or ARIA notes in a story's source (they belong in the descriptor). */
export function handWrittenA11y(source: string): string[] {
  const found: string[] = [];
  if (/\ba11y\s*:/.test(source)) {
    found.push('meta.a11y');
  }
  if (/\b(Keyboard|ARIA):/.test(source)) {
    found.push('a "Keyboard:" or "ARIA:" note');
  }
  return found;
}
