import type { CollectionSchema, ViewDefinition, ViewDefinitionComponentNode } from '@kn/sdk';
import { isAuditField } from './fields.ts';
import compiled from './view-runtime/compiled.json' with { type: 'json' };

function versionOf(key: string): string {
  const entry = (compiled as readonly { readonly key: string; readonly version: string }[]).find(
    (candidate) => candidate.key === key,
  );
  if (entry === undefined) {
    throw new Error(`defaultRecordView: ${key} is not compiled`);
  }
  return entry.version;
}

function node(
  id: string,
  type: string,
  props: Readonly<Record<string, unknown>>,
  slots: ViewDefinitionComponentNode['slots'] = {},
): ViewDefinitionComponentNode {
  return { kind: 'component', id, type, componentVersion: versionOf(type), props: { ...props }, slots, events: {} };
}

/**
 * The default record page as a view definition (spec p2/34): what the generated page shows, for
 * the page builder to start from. Permissions are not applied here: the blocks apply them per caller.
 */
export function defaultRecordView(schema: CollectionSchema): ViewDefinition {
  const fields = [
    ...schema.fields.filter((field) => !isAuditField(field)),
    ...schema.fields.filter((field) => isAuditField(field)),
  ];
  return {
    schemaVersion: 1,
    state: {},
    sources: {},
    actions: {},
    nodes: [
      node(
        'record',
        'kn.record-detail',
        { collection: schema.name, id: { $route: 'id' } },
        {
          header: [node('header', 'kn.record-header', {})],
          body: [
            node(
              'fields',
              'kn.record-section',
              {},
              {
                children: fields.map((field) => node(`field-${field.name}`, 'kn.record-field', { field: field.name })),
              },
            ),
            ...(schema.relatedLists ?? []).map((related) =>
              node(`related-${related.collection}-${related.field}`, 'kn.related-list', {
                collection: related.collection,
                field: related.field,
                ...(related.displayName === undefined ? {} : { title: related.displayName }),
              }),
            ),
          ],
        },
      ),
    ],
  };
}
