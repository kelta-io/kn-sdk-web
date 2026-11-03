import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { type CollectionSchemaInput, generateTypes } from './generate.ts';

const input = (schema: Record<string, unknown> = {}, name = 'orders'): CollectionSchemaInput => ({
  name,
  schemaHash: 'sha256:example',
  schema: { type: 'object', properties: {}, ...schema },
});

describe('schema type generation', () => {
  it('separates read, create and update shapes with audit fields and relationship linkage', () => {
    const result = generateTypes([
      input({
        required: ['name', 'owner'],
        properties: {
          name: { type: 'string', 'x-kn-immutable': true },
          amount: { type: 'number' },
          calculated: { type: 'number', 'x-kn-derived': true },
          owner: { type: 'string', 'x-kn-ref': { type: 'users', by: 'id' } },
        },
      }),
    ]);
    expect(result).toContain('readonly name: string;');
    expect(result).toContain('readonly amount: number | null;');
    expect(result).toContain('readonly owner: ToOne<"users">;');
    expect(result).toContain('readonly owner: Identifier<"users">;');
    expect(result).toContain('readonly createdAt: string;');
    expect(result).toContain("readonly updatedBy: ToOne<'users'>;");
    const create = result.split('export interface OrdersCreate')[1]?.split('export interface OrdersUpdate')[0];
    const update = result.split('export interface OrdersUpdate')[1];
    expect(create).toContain('readonly name: string');
    expect(create).not.toContain('calculated');
    expect(update).not.toContain('readonly name');
    expect(update).not.toContain('calculated');
    expect(update).toContain('readonly owner?: Identifier<"users">;');
  });

  it('escapes source injection in documentation, hashes and enum values', () => {
    const payload = '*/\nthrow new Error("executed"); /*';
    const source = generateTypes([
      {
        ...input({ properties: { value: { type: 'string', description: payload, enum: [payload] } } }),
        schemaHash: payload,
      },
    ]);
    const parsed = ts.createSourceFile('generated.ts', source, ts.ScriptTarget.Latest, true);
    expect(
      parsed.statements.every((statement) => !ts.isThrowStatement(statement) && !ts.isExpressionStatement(statement)),
    ).toBe(true);
    const output = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.ESNext },
      reportDiagnostics: true,
    });
    expect(output.diagnostics).toEqual([]);
    expect(source).toContain('*\\/');
    expect(source).toContain(JSON.stringify(payload));
  });

  it('is deterministic and orders fields by metadata then name', () => {
    const a = input({
      properties: { z: { type: 'string' }, b: { type: 'string', 'x-kn-order': 1 }, a: { type: 'string' } },
    });
    const b = input({}, 'accounts');
    expect(generateTypes([a, b])).toBe(generateTypes([b, a]));
    const text = generateTypes([a]);
    expect(text.indexOf('readonly b:')).toBeLessThan(text.indexOf('readonly a:'));
    expect(text.indexOf('readonly a:')).toBeLessThan(text.indexOf('readonly z:'));
  });

  it('rejects ambiguous names and invalid or absent properties', () => {
    expect(() => generateTypes([input({}, 'order-items'), input({}, 'order_items')])).toThrow('same type prefix');
    expect(() => generateTypes([input({ properties: { 'bad-name': { type: 'string' } } })])).toThrow(
      'Invalid property',
    );
    expect(() => generateTypes([input({ required: ['missing'] })])).toThrow('has no schema');
  });

  it('skips known core schemas and requires an SDK upgrade for unknown core contracts', () => {
    const core = input({ $id: 'known', 'x-kn-package': 'core' });
    expect(generateTypes([core], { coreSchemaIds: ['known'] })).toContain('export {};');
    expect(generateTypes([core], { coreSchemaIds: ['known'] })).not.toContain('import type');
    expect(() => generateTypes([core], { coreSchemaIds: [] })).toThrow('upgrade @kn/sdk');
    expect(generateTypes([core], { core: true })).toContain('CORE_SCHEMA_IDS');
  });

  it('maps protocol references and keeps unknown JSON non-null when required', () => {
    const text = generateTypes(
      [
        input({
          required: ['known', 'unknown'],
          properties: {
            known: { $ref: 'urn:test#/properties/value' },
            unknown: { type: 'object' },
          },
        }),
      ],
      { protocolTypes: { 'urn:test': 'ProtocolValue' } },
    );
    expect(text).toContain('NonNullable<NonNullable<ProtocolValue>["value"]>');
    expect(text).toContain('readonly unknown: NonNullable<JsonValue>;');
    expect(text).toContain('Readonly<Record<string, never>>');
  });

  it('makes read-only collections unwritable without unused linkage imports', () => {
    const text = generateTypes([
      input({ readOnly: true, properties: { owner: { 'x-kn-ref': { type: 'users', by: 'id' } } } }),
    ]);
    expect(text).toContain('export type OrdersCreate = never;');
    expect(text).toContain('export type OrdersUpdate = never;');
    expect(text).not.toContain('Identifier');
  });

  it('maps primitive fields, key references and arrays without removing item nulls', () => {
    const text = generateTypes([
      input({
        required: ['key', 'count', 'enabled', 'items', 'jsonItems', 'enumItems', 'nulls'],
        properties: {
          key: { type: 'string', format: 'date', 'x-kn-ref': { type: 'users', by: 'key' } },
          count: { type: 'integer' },
          enabled: { type: 'boolean' },
          items: { type: 'array', items: { type: ['string', 'null'] } },
          jsonItems: { type: 'array', items: {} },
          nulls: { type: 'array', items: { type: ['null'] } },
          enumItems: { type: 'array', items: { type: ['string', 'null'], enum: ['open', null] } },
        },
      }),
    ]);
    expect(text).toContain('readonly key: string;');
    expect(text).toContain('@format "date"');
    expect(text).toContain('readonly count: number;');
    expect(text).toContain('readonly enabled: boolean;');
    expect(text).toContain('readonly items: (string | null)[];');
    expect(text).toContain('readonly jsonItems: (JsonValue)[];');
    expect(text).toContain('readonly nulls: (null)[];');
    expect(text).toContain('readonly enumItems: ("open" | null)[];');
  });

  it('retains nullable protocol projections and dynamic/unknown JSON within arrays', () => {
    const text = generateTypes(
      [
        input({
          required: ['known', 'unknown', 'dynamic'],
          properties: {
            known: { type: 'array', items: { $ref: 'urn:test#/properties/value' } },
            unknown: { type: 'array', items: { $ref: 'urn:unknown' } },
            dynamic: { type: 'array', items: { 'x-kn-schema-from': { field: 'schema' } } },
          },
        }),
      ],
      { protocolTypes: { 'urn:test': 'ProtocolValue' } },
    );
    expect(text).toContain('readonly known: (Exclude<NonNullable<ProtocolValue>["value"], undefined>)[];');
    expect(text).toContain('readonly unknown: (JsonValue)[];');
    expect(text).toContain('readonly dynamic: (JsonValue)[];');
  });
});

it('picklist annotations preserve machine string and native string-array record/write types', () => {
  const text = generateTypes([
    input({
      required: ['state', 'tags'],
      properties: {
        state: {
          type: 'string',
          'x-kn-picklist': {
            values: [
              { value: 'open', label: 'Open' },
              { value: 'old', active: false },
            ],
            restricted: false,
          },
        },
        tags: { type: 'array', items: { type: 'string' }, 'x-kn-picklist': { values: [{ value: 'open' }] } },
      },
    }),
  ]);
  expect(text).toContain('readonly state: string;');
  expect(text).toContain('readonly tags: (string)[];');
  expect(text).toContain('readonly tags?: (string)[];');
  expect(text).not.toContain('"open" |');
});
