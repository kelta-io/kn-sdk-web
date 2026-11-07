import { type CollectionQuery, type CollectionSchema, classifyError, fieldValue } from '@kn/sdk';
import { useCollectionDefinition, useRecords } from '@kn/sdk/react';
import {
  Section,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  useT,
  VisuallyHidden,
} from '@kn/ui';
import { type ReactNode, useContext, useMemo } from 'react';
import { BlockError } from './BlockError.tsx';
import { RouteLink, useBlocks } from './context.tsx';
import { FieldValue } from './FieldValue.tsx';
import {
  collectionLabel,
  displayValue,
  fieldLabel,
  fieldVisibility,
  isSortable,
  listColumns,
  objectPermission,
} from './fields.ts';
import { useReferenceLabels } from './hooks.ts';
import { RecordContext, type RecordContextValue } from './record-page.tsx';

export interface RelatedListProps {
  /** The child collection. */
  readonly collection: string;
  /** The child's reference to this record. */
  readonly field: string;
  /** Field names; default as in `RecordList`, without the reference itself. */
  readonly columns?: readonly string[] | undefined;
  readonly sortField?: string | undefined;
  readonly sortDirection?: 'asc' | 'desc' | undefined;
  /** Rows shown, 1 to 200. */
  readonly limit?: number | undefined;
  /** The `h2`; default the child collection's name. */
  readonly title?: string | undefined;
  readonly testId?: string | undefined;
}

/**
 * The child records of the record `kn.record-detail` read (spec p2/34 R2, R9): an ordinary list
 * filter on the reference field, so the child's own authorization applies. A caller without read
 * on the child, or on the reference field, sees nothing. When more rows exist it links to the
 * child's list by route. Test ids: `related-list`, `related-row-<i>`, `related-more`.
 */
export function RelatedList(props: RelatedListProps): ReactNode {
  const context = useContext(RecordContext);
  const { permissions } = useBlocks();
  if (
    context === null ||
    !objectPermission(permissions, props.collection).canRead ||
    fieldVisibility(permissions, props.collection, props.field) === 'HIDDEN'
  ) {
    return null;
  }
  return <Readable {...props} parent={context} />;
}

function Readable(props: RelatedListProps & { readonly parent: RecordContextValue }): ReactNode {
  const schema = useCollectionDefinition(props.collection);
  const testId = props.testId ?? 'related-list';
  if (schema.isError) {
    return hiddenFailure(schema.error) ? null : (
      <div data-testid={testId}>
        <BlockError error={schema.error} onRetry={() => void schema.refetch()} what="collection" />
      </div>
    );
  }
  if (schema.data === undefined) {
    return <Loading testId={testId} />;
  }
  return <Rows {...props} testId={testId} schema={schema.data} />;
}

/** The child answered that this caller may not have it: the same as no read permission. */
function hiddenFailure(error: unknown): boolean {
  const kind = classifyError(error);
  return kind === 'forbidden' || kind === 'not-found';
}

function Loading({ testId }: { readonly testId: string }): ReactNode {
  const t = useT();
  return (
    <div data-testid={testId} aria-busy="true" className="flex flex-col gap-2">
      <VisuallyHidden>{t('blocks.list.loading')}</VisuallyHidden>
      <Skeleton className="h-9 w-full" />
    </div>
  );
}

interface RowsProps extends RelatedListProps {
  readonly testId: string;
  readonly parent: RecordContextValue;
  readonly schema: CollectionSchema;
}

function Rows({
  collection,
  field,
  columns,
  sortField,
  sortDirection,
  limit = 5,
  title,
  testId,
  parent,
  schema,
}: RowsProps): ReactNode {
  const t = useT();
  const { navigation, permissions } = useBlocks();
  const parentId = parent.record.id;
  const query = useMemo<CollectionQuery>(
    () => ({
      filter: { [field]: { eq: parentId } },
      ...(sortField !== undefined && isSortable(schema.fields.find((candidate) => candidate.name === sortField))
        ? { sort: [sortDirection === 'desc' ? `-${sortField}` : sortField] }
        : {}),
      page: { number: 1, size: limit },
    }),
    [field, parentId, sortField, sortDirection, limit, schema],
  );
  const list = useRecords(collection, query);
  const records = list.data?.data ?? [];
  const shown = useMemo(
    () => listColumns(schema, permissions, columns).filter((column) => columns !== undefined || column.name !== field),
    [schema, permissions, columns, field],
  );
  const references = useReferenceLabels(shown, records);
  if (list.isError) {
    return hiddenFailure(list.error) ? null : (
      <div data-testid={testId}>
        <BlockError error={list.error} onRetry={() => void list.refetch()} what="collection" />
      </div>
    );
  }
  if (list.data === undefined) {
    return <Loading testId={testId} />;
  }
  const label = title ?? collectionLabel(schema);
  const listRoute = parent.routes.list;
  const more = (list.data.meta.page?.totalPages ?? 1) > 1;
  return (
    <Section testId={testId} title={label}>
      {records.length === 0 ? (
        <p className="m-0 text-muted-fg text-sm">{t('blocks.related.empty')}</p>
      ) : (
        <Table>
          <TableHead>
            <TableRow>
              {shown.map((column) => (
                <TableHeaderCell key={column.name}>{fieldLabel(column)}</TableHeaderCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {records.map((record, index) => {
              const target = navigation.recordRoute?.(collection, record.id) ?? null;
              return (
                <TableRow key={record.id} testId={`related-row-${index}`}>
                  {shown.map((column, position) => {
                    const value = fieldValue(record, column.name);
                    return (
                      <TableCell key={column.name}>
                        {position === 0 && target !== null ? (
                          <RouteLink route={target.route} params={target.params} className="text-primary underline">
                            {displayValue(record, schema)}
                          </RouteLink>
                        ) : (
                          <FieldValue
                            field={column}
                            value={value}
                            reference={typeof value === 'string' ? references.get(column.name)?.get(value) : undefined}
                            attributes={record.attributes}
                          />
                        )}
                      </TableCell>
                    );
                  })}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
      {more && listRoute !== undefined ? (
        <RouteLink
          route={listRoute}
          params={{ collection }}
          data-testid="related-more"
          className="text-primary text-sm underline"
        >
          {t('blocks.related.all', { collection: label })}
        </RouteLink>
      ) : null}
    </Section>
  );
}
