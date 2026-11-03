/** Data hooks the blocks share: renderer keys and reference labels. */
import { type CollectionSchema, type CollectionSchemaField, fieldValue, type JsonApiResource } from '@kn/sdk';
import type { FieldTypeEntry } from '@kn/sdk/react';
import { collectionSchemaQuery, recordsQuery, useApi, useFieldTypes } from '@kn/sdk/react';
import { useQueries } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { displayValue, isRenderer, type Renderer } from './fields.ts';

const warned = new Set<string>();

export interface Renderers {
  /** False while the `field-types` catalog loads. */
  readonly ready: boolean;
  /** The control's key: the entry's `renderer`. */
  rendererOf(field: CollectionSchemaField): Renderer;
  /** The display's key: the entry's `formatter ?? renderer` (spec p2/05 D12). */
  formatterOf(field: CollectionSchemaField): Renderer;
  /** Catalog storage semantics, independent of the logical key or renderer. */
  storageTypeOf(field: CollectionSchemaField): FieldTypeEntry['storageType'];
  /** The suffixes of the entry's companions: the record serves each as `<field>_<suffix>`. */
  companionsOf(field: CollectionSchemaField): readonly string[];
}

const NO_COMPANIONS: readonly string[] = [];

function computedRenderer(field: CollectionSchemaField): Renderer {
  return field.returnType === 'BOOLEAN' ? 'checkbox' : field.returnType === 'NUMBER' ? 'number' : 'text';
}

function known(field: CollectionSchemaField, key: string | null | undefined): Renderer {
  if (isRenderer(key)) {
    return key;
  }
  const warning = `${field.type}:${String(key)}`;
  if (!warned.has(warning)) {
    warned.add(warning);
    console.warn(`@kn/blocks: no renderer '${String(key)}' for field type '${field.type}'; using text`);
  }
  return 'text';
}

/**
 * A field's renderer key from the `field-types` catalog (spec p1/03, X6). An unknown key, or a
 * type the catalog does not list, falls back to `text` with a console warning.
 */
export function useRenderers(): Renderers {
  const fieldTypes = useFieldTypes();
  const types = fieldTypes.data;
  const rendererOf = useCallback(
    (field: CollectionSchemaField): Renderer =>
      field.computed
        ? computedRenderer(field)
        : types === undefined
          ? 'text'
          : known(field, types.get(field.type)?.renderer),
    [types],
  );
  const formatterOf = useCallback(
    (field: CollectionSchemaField): Renderer => {
      if (field.computed) return computedRenderer(field);
      if (types === undefined) {
        return 'text';
      }
      const entry = types.get(field.type);
      return known(field, entry?.formatter ?? entry?.renderer);
    },
    [types],
  );
  const companionsOf = useCallback(
    (field: CollectionSchemaField): readonly string[] =>
      types?.get(field.type)?.companions.map((companion) => companion.suffix) ?? NO_COMPANIONS,
    [types],
  );
  const storageTypeOf = useCallback((field: CollectionSchemaField) => types?.get(field.type)?.storageType, [types]);
  // A failed catalog read is not fatal: every field renders as text.
  return { ready: !fieldTypes.isPending, rendererOf, formatterOf, companionsOf, storageTypeOf };
}

export interface ReferenceTarget {
  readonly label: string;
  readonly collection: string;
  readonly id: string;
}

/** Field name → target id → the target's display value. */
export type ReferenceLabels = ReadonlyMap<string, ReadonlyMap<string, ReferenceTarget>>;

/**
 * The display values of the references on a page: one `GET /api/<target>?filter[id][in]=<ids>`
 * per reference field, never `include` (spec p1/11 → Record list). A target the caller cannot
 * read shows its id.
 */
export function useReferenceLabels(
  fields: readonly CollectionSchemaField[],
  records: readonly JsonApiResource[],
): ReferenceLabels {
  const client = useApi();
  const references = useMemo(
    () =>
      fields.flatMap((field) => {
        const target = field.reference?.target;
        if (target === undefined) {
          return [];
        }
        const ids = [
          ...new Set(
            records
              .map((record) => fieldValue(record, field.name))
              .filter((id): id is string => typeof id === 'string'),
          ),
        ].sort();
        return ids.length === 0 ? [] : [{ field: field.name, target, ids }];
      }),
    [fields, records],
  );
  const schemas = useQueries({
    queries: references.map((reference) => collectionSchemaQuery(client, reference.target)),
  });
  const pages = useQueries({
    queries: references.map((reference) =>
      recordsQuery(client, reference.target, {
        filter: { id: { in: reference.ids } },
        page: { number: 1, size: reference.ids.length },
      }),
    ),
  });
  return useMemo(() => {
    const labels = new Map<string, Map<string, ReferenceTarget>>();
    references.forEach((reference, index) => {
      const schema: CollectionSchema | undefined = schemas[index]?.data;
      const found = new Map<string, ReferenceTarget>();
      for (const record of pages[index]?.data?.data ?? []) {
        found.set(record.id, { label: displayValue(record, schema), collection: reference.target, id: record.id });
      }
      labels.set(reference.field, found);
    });
    return labels;
  }, [references, schemas, pages]);
}
