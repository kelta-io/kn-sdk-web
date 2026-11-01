/** Data hooks the blocks share: renderer keys and reference labels. */
import {
  type CollectionSchema,
  type CollectionSchemaField,
  collectionSchemaQuery,
  filterParam,
  type JsonApiResource,
  recordsQuery,
  useApi,
  useFieldTypes,
} from '@kn/sdk';
import { useQueries } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { displayValue, isRenderer, type Renderer } from './fields.ts';

const warned = new Set<string>();

export interface Renderers {
  /** False while the `field-types` catalog loads. */
  readonly ready: boolean;
  rendererOf(field: CollectionSchemaField): Renderer;
}

/**
 * A field's renderer key from the `field-types` catalog (spec p1/03, X6). An unknown key, or a
 * type the catalog does not list, falls back to `text` with a console warning.
 */
export function useRenderers(): Renderers {
  const fieldTypes = useFieldTypes();
  const types = fieldTypes.data;
  const rendererOf = useCallback(
    (field: CollectionSchemaField): Renderer => {
      if (types === undefined) {
        return 'text';
      }
      const renderer = types.get(field.type)?.renderer;
      if (isRenderer(renderer)) {
        return renderer;
      }
      const key = `${field.type}:${String(renderer)}`;
      if (!warned.has(key)) {
        warned.add(key);
        console.warn(`@kn/blocks: no renderer '${String(renderer)}' for field type '${field.type}'; using text`);
      }
      return 'text';
    },
    [types],
  );
  // A failed catalog read is not fatal: every field renders as text.
  return { ready: !fieldTypes.isPending, rendererOf };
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
            records.map((record) => record.attributes[field.name]).filter((id): id is string => typeof id === 'string'),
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
      recordsQuery(client, reference.target, [
        filterParam('id', 'in', reference.ids),
        ['page[size]', String(reference.ids.length)],
      ]),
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
