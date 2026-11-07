/** Pure schema-to-TypeScript generation (spec p2/10 G1–G10). No network or filesystem access. */
import packageInfo from '../../package.json' with { type: 'json' };
import { CORE_SCHEMA_IDS } from '../generated/core.ts';
import typeNames from '../schemas/type-names.json' with { type: 'json' };

export interface CollectionSchemaInput {
  readonly name: string;
  readonly schema: Readonly<Record<string, unknown>>;
  readonly schemaHash: string;
}
export interface GenerateTypesOptions {
  /** Build core's bundled types instead of omitting the SDK's known core schemas. */
  readonly core?: boolean;
  readonly coreSchemaIds?: readonly string[];
  readonly protocolTypes?: Readonly<Record<string, string>>;
}

type Schema = Readonly<Record<string, unknown>>;
const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const object = (value: unknown): Schema =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Schema) : {};
const literal = (value: unknown): string =>
  JSON.stringify(value).replaceAll('\u2028', '\\u2028').replaceAll('\u2029', '\\u2029');
const identifier = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/;

/** Doc text is data: it cannot terminate a comment or introduce source tokens. */
function comment(text: string): string {
  return [...text.replace(/\r\n?|\u2028|\u2029/g, '\n').replaceAll('*/', '*\\/')]
    .map((character) => (character.charCodeAt(0) < 32 && character !== '\n' && character !== '\t' ? ' ' : character))
    .join('');
}
function docs(schema: Schema): string {
  const lines: string[] = [];
  for (const key of ['title', 'description']) if (typeof schema[key] === 'string') lines.push(schema[key]);
  for (const key of [
    'readOnly',
    'writeOnly',
    'x-kn-immutable',
    'format',
    'default',
    'minimum',
    'maximum',
    'minLength',
    'maxLength',
    'minItems',
    'maxItems',
  ]) {
    if (schema[key] !== undefined) lines.push(`@${key} ${literal(schema[key])}`);
  }
  return lines.length === 0
    ? ''
    : `  /**\n${comment(lines.join('\n'))
        .split('\n')
        .map((line) => `   * ${line}`)
        .join('\n')}\n   */\n`;
}
function prefix(name: string): string {
  if (!/^[a-z][a-z0-9_-]*$/.test(name)) throw new Error(`Invalid collection name ${literal(name)}`);
  return name
    .split(/[-_]/)
    .filter(Boolean)
    .map((part) => part[0]?.toUpperCase() + part.slice(1))
    .join('');
}
function fields(schema: Schema): [string, Schema][] {
  return Object.entries(object(schema.properties))
    .map(([name, value]): [string, Schema] => {
      if (!/^[a-zA-Z][a-zA-Z0-9_]*$/.test(name)) throw new Error(`Invalid property name ${literal(name)}`);
      if (['createdAt', 'updatedAt', 'createdBy', 'updatedBy'].includes(name))
        throw new Error(`Schema repeats audit property ${name}`);
      return [name, object(value)];
    })
    .sort(([a, x], [b, y]) => {
      const xOrder = typeof x['x-kn-order'] === 'number' ? x['x-kn-order'] : Number.MAX_SAFE_INTEGER;
      const yOrder = typeof y['x-kn-order'] === 'number' ? y['x-kn-order'] : Number.MAX_SAFE_INTEGER;
      return xOrder - yOrder || compare(a, b);
    });
}
function target(schema: Schema): string | undefined {
  const reference = object(schema['x-kn-ref']);
  return reference.by === 'id' && typeof reference.type === 'string' ? reference.type : undefined;
}

/** Computed values may be present and explicitly null even when the property is required. */
function explicitNull(schema: Schema): boolean {
  return (
    schema.type === 'null' ||
    (Array.isArray(schema.type) && schema.type.includes('null')) ||
    (Array.isArray(schema.enum) && schema.enum.includes(null)) ||
    (Array.isArray(schema.anyOf) && schema.anyOf.some((branch) => explicitNull(object(branch))))
  );
}

export function generateTypes(inputs: readonly CollectionSchemaInput[], options: GenerateTypesOptions = {}): string {
  const knownCore = new Set(options.coreSchemaIds ?? CORE_SCHEMA_IDS);
  const protocols: Readonly<Record<string, string>> = options.protocolTypes ?? typeNames;
  const imports = new Set(['ResourceObject', 'ToOne']);
  const names = new Map<string, string>();
  const collections = [...inputs].sort((a, b) => compare(a.name, b.name));
  const selected = collections.filter((input) => {
    const id = input.schema.$id;
    if (options.core === true) return true;
    if (typeof id === 'string' && knownCore.has(id)) return false;
    if (input.schema['x-kn-package'] === 'core' && typeof id === 'string') {
      throw new Error(`This server serves ${literal(id)}; upgrade @kn/sdk`);
    }
    return true;
  });
  for (const input of collections) {
    const name = prefix(input.name);
    const earlier = names.get(name);
    if (earlier !== undefined)
      throw new Error(`Collections ${literal(earlier)} and ${literal(input.name)} have the same type prefix ${name}`);
    names.set(name, input.name);
    fields(input.schema);
  }
  function valueType(schema: Schema, attribute = true): string {
    if (schema['x-kn-schema-from'] !== undefined) {
      imports.add('JsonValue');
      return attribute ? 'NonNullable<JsonValue>' : 'JsonValue';
    }
    if (Array.isArray(schema.anyOf) && schema.anyOf.length > 0) {
      // Preserve branch wire types (not inferred renderer types), including exact decimal
      // strings. Outer attribute nullability continues to follow collection requiredness;
      // nested/array schemas retain their explicit null branch.
      const alternatives = [...new Set(schema.anyOf.map((branch) => valueType(object(branch), attribute)))].filter(
        (type) => type !== 'never',
      );
      return alternatives.length ? alternatives.join(' | ') : 'never';
    }
    if (Array.isArray(schema.enum) && schema.enum.length > 0) {
      const values = attribute ? schema.enum.filter((value) => value !== null) : schema.enum;
      return values.length === 0 ? 'never' : values.map(literal).join(' | ');
    }
    if (typeof schema.$ref === 'string') {
      const [id = '', fragment = ''] = schema.$ref.split('#', 2);
      const name = protocols[id];
      if (name !== undefined) {
        if (!identifier.test(name)) throw new Error(`Invalid protocol type name ${literal(name)}`);
        const path = fragment === '' ? [] : fragment.split('/').slice(1);
        const properties: string[] = [];
        for (let i = 0; i < path.length; i += 2) {
          if (path[i] !== 'properties' || path[i + 1] === undefined) {
            imports.add('JsonValue');
            return attribute ? 'NonNullable<JsonValue>' : 'JsonValue';
          }
          properties.push(path[i + 1]?.replaceAll('~1', '/').replaceAll('~0', '~') ?? '');
        }
        imports.add(name);
        const projected = properties.reduce((type, property) => `NonNullable<${type}>[${literal(property)}]`, name);
        return attribute ? `NonNullable<${projected}>` : `Exclude<${projected}, undefined>`;
      }
      imports.add('JsonValue');
      return attribute ? 'NonNullable<JsonValue>' : 'JsonValue';
    }
    const types = Array.isArray(schema.type) ? schema.type.filter((type) => type !== 'null') : [schema.type];
    if (Array.isArray(schema.type) && schema.type.includes('null')) {
      if (types.length === 0) return attribute ? 'never' : 'null';
      if (!attribute) return `${valueType({ ...schema, type: types }, false)} | null`;
    }
    const type = types.length === 1 ? types[0] : undefined;
    switch (type) {
      case 'string':
        return 'string';
      case 'integer':
      case 'number':
        return 'number';
      case 'boolean':
        return 'boolean';
      case 'null':
        return attribute ? 'never' : 'null';
      case 'array':
        return `(${valueType(object(schema.items), false)})[]`;
      default:
        imports.add('JsonValue');
        return attribute ? 'NonNullable<JsonValue>' : 'JsonValue';
    }
  }
  const definitions: string[] = [];
  for (const input of selected) {
    const name = prefix(input.name);
    const required = new Set(Array.isArray(input.schema.required) ? input.schema.required : []);
    const properties = fields(input.schema);
    for (const key of required)
      if (!properties.some(([name]) => name === key))
        throw new Error(`Required property ${literal(key)} has no schema`);
    const attributes: string[] = [];
    const relationships: string[] = [];
    const createAttributes: string[] = [],
      createRelations: string[] = [],
      updateAttributes: string[] = [],
      updateRelations: string[] = [];
    let requiredAttributes = false,
      requiredRelations = false;
    for (const [key, property] of properties) {
      const relation = target(property);
      const computed = property['x-kn-computed'] === true;
      const type = relation === undefined ? valueType(property, !computed) : `Identifier<${literal(relation)}>`;
      if (
        relation !== undefined &&
        input.schema.readOnly !== true &&
        property.readOnly !== true &&
        property['x-kn-derived'] !== true &&
        !computed
      )
        imports.add('Identifier');
      const nullable = required.has(key) || (computed && explicitNull(property)) ? '' : ' | null';
      const member = `${docs(property)}  readonly ${key}: ${relation === undefined ? type + nullable : `ToOne<${literal(relation)}>`};`;
      // A write-only field is accepted and never served (spec p2/21 R6, R11): input types only.
      if (property.writeOnly !== true) (relation === undefined ? attributes : relationships).push(member);
      if (computed || property.readOnly === true || property['x-kn-derived'] === true) continue;
      const create = `${docs(property)}    readonly ${key}${required.has(key) ? '' : '?'}: ${type}${nullable};`;
      (relation === undefined ? createAttributes : createRelations).push(create);
      if (required.has(key)) {
        if (relation === undefined) requiredAttributes = true;
        else requiredRelations = true;
      }
      if (property['x-kn-immutable'] !== true)
        (relation === undefined ? updateAttributes : updateRelations).push(
          `${docs(property)}    readonly ${key}?: ${type}${nullable};`,
        );
    }
    attributes.push('  readonly createdAt: string;', '  readonly updatedAt: string;');
    relationships.push("  readonly createdBy: ToOne<'users'>;", "  readonly updatedBy: ToOne<'users'>;");
    definitions.push(
      `export interface ${name}Attributes {\n${attributes.join('\n')}\n}`,
      `export interface ${name}Relationships {\n${relationships.join('\n')}\n}`,
      `export type ${name}Record = ResourceObject<${literal(input.name)}, ${name}Attributes, ${name}Relationships>;`,
    );
    for (const [suffix, attrs, refs, attrRequired, refsRequired] of [
      ['Create', createAttributes, createRelations, requiredAttributes, requiredRelations],
      ['Update', updateAttributes, updateRelations, false, false],
    ] as const) {
      if (input.schema.readOnly === true) {
        definitions.push(`export type ${name}${suffix} = never;`);
        continue;
      }
      const members = (values: readonly string[]) =>
        values.length === 0 ? 'Readonly<Record<string, never>>' : `{\n${values.join('\n')}\n  }`;
      definitions.push(
        `export interface ${name}${suffix} {\n  readonly attributes${attrRequired ? '' : '?'}: ${members(attrs)};\n  readonly relationships${refsRequired ? '' : '?'}: ${members(refs)};\n}`,
      );
    }
  }
  const header = `/**\n * Generated by @kn/sdk ${packageInfo.version}. Do not edit.\n${selected
    .map((input) =>
      comment(`${input.name}: ${input.schemaHash}`)
        .split('\n')
        .map((line) => ` * ${line}`)
        .join('\n'),
    )
    .join('\n')}\n */`;
  if (selected.length === 0)
    return `${header}\nexport {};\n${options.core === true ? 'export const CORE_SCHEMA_IDS: readonly string[] = [];\n' : ''}`;
  const registry = selected.map((input) => {
    const p = prefix(input.name);
    return `    ${literal(input.name)}: { record: ${p}Record; create: ${p}Create; update: ${p}Update };`;
  });
  const ids =
    options.core === true
      ? `\nexport const CORE_SCHEMA_IDS: readonly string[] = ${literal(selected.map((input) => input.schema.$id).filter((id) => typeof id === 'string'))};\n`
      : '';
  return `${header}\nimport type { ${[...imports].sort(compare).join(', ')} } from '@kn/sdk';\n\n${definitions.join('\n\n')}\n\ndeclare module '@kn/sdk' {\n  interface CollectionTypes {\n${registry.join('\n')}\n  }\n}\n${ids}`;
}
