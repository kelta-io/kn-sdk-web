/**
 * The board mode of a record list (spec p2/28 → Kanban): lanes from the lane field's active
 * picklist options, then other values on the page, then "—"; a move is a `PATCH` of the lane
 * field under `If-Match`. Loaded on first use only.
 */
import {
  type CollectionSchema,
  type CollectionSchemaField,
  etagOf,
  fieldValue,
  isApiError,
  type JsonApiResource,
} from '@kn/sdk';
import { useUpdateRecord } from '@kn/sdk/react';
import { Badge, Button, Card, Icon, Menu, useT } from '@kn/ui';
import { type DragEvent, type ReactNode, useEffect, useState } from 'react';
import { RouteLink, type RouteParams } from '../context.tsx';
import { FieldValue } from '../FieldValue.tsx';
import { displayValue, fieldLabel } from '../fields.ts';
import type { ReferenceLabels } from '../hooks.ts';
import { type Aggregate, groupKey } from './query.ts';

export interface KanbanBoardProps {
  readonly collection: string;
  readonly schema: CollectionSchema;
  readonly laneField: CollectionSchemaField;
  /** Up to 3 fields a card shows besides the display field. */
  readonly cardFields: readonly CollectionSchemaField[];
  readonly records: readonly JsonApiResource[];
  readonly references: ReferenceLabels;
  /** Lane counts over the whole result. */
  readonly aggregate: Aggregate | undefined;
  /** The caller may edit the lane field: drag and "Move to…" show. */
  readonly canMove: boolean;
  readonly detailRoute: string;
  readonly linkParams: (record: JsonApiResource) => RouteParams;
  /** Reads the page and the counts again (after a refused move). */
  readonly onRefresh: () => void;
}

interface Lane {
  readonly key: string | null;
  readonly label: string;
}

/** `kanban-lane-<value>`; "—" for the lane of no value. */
export function laneTestId(key: string | null): string {
  return `kanban-lane-${key ?? '—'}`;
}

export function KanbanBoard({
  collection,
  schema,
  laneField,
  cardFields,
  records,
  references,
  aggregate,
  canMove,
  detailRoute,
  linkParams,
  onRefresh,
}: KanbanBoardProps): ReactNode {
  const t = useT();
  const update = useUpdateRecord(collection);
  const [moves, setMoves] = useState<ReadonlyMap<string, string | null>>(() => new Map());
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);

  // A move stays shown until the page read after it shows the record in its new lane.
  useEffect(() => {
    setMoves((current) => {
      const next = new Map(current);
      for (const [id, key] of current) {
        const record = records.find((candidate) => candidate.id === id);
        if (record === undefined || groupKey(fieldValue(record, laneField.name)) === key) next.delete(id);
      }
      return next.size === current.size ? current : next;
    });
  }, [records, laneField.name]);

  const laneOf = (record: JsonApiResource): string | null =>
    moves.has(record.id) ? (moves.get(record.id) ?? null) : groupKey(fieldValue(record, laneField.name));
  const options = laneField.picklist?.values ?? [];
  const lanes: Lane[] = options
    .filter((option) => option.active !== false)
    .map((option) => ({ key: option.value, label: option.label ?? option.value }));
  const extra = new Set<string>();
  let empty = false;
  for (const record of records) {
    const key = laneOf(record);
    if (key === null) empty = true;
    else if (!lanes.some((lane) => lane.key === key)) extra.add(key);
  }
  for (const group of aggregate?.status === 'ok' ? aggregate.groups : []) {
    if (groupKey(group.key[laneField.name]) === null) empty = true;
  }
  for (const key of extra) {
    lanes.push({ key, label: options.find((option) => option.value === key)?.label ?? key });
  }
  if (empty) {
    lanes.push({ key: null, label: t('blocks.list.noValue') });
  }
  const countOf = (key: string | null): number | undefined =>
    aggregate?.status === 'ok'
      ? (aggregate.groups.find((group) => groupKey(group.key[laneField.name]) === key)?.count ?? 0)
      : undefined;

  async function move(record: JsonApiResource, key: string | null): Promise<void> {
    if (laneOf(record) === key) return;
    setError(null);
    setMoves((current) => new Map(current).set(record.id, key));
    const updatedAt = record.attributes?.updatedAt;
    try {
      await update.mutateAsync({
        id: record.id,
        attributes: { [laneField.name]: key },
        ifMatch: typeof updatedAt === 'string' ? etagOf(updatedAt) : null,
      });
    } catch (failure) {
      setMoves((current) => {
        const next = new Map(current);
        next.delete(record.id);
        return next;
      });
      setError(
        isApiError(failure) && failure.code === 'STALE_WRITE'
          ? t('blocks.kanban.stale', { name: displayValue(record, schema) })
          : t('blocks.kanban.failed', { name: displayValue(record, schema) }),
      );
      onRefresh();
    }
  }

  function onDrop(event: DragEvent<HTMLElement>, key: string | null): void {
    event.preventDefault();
    const id = event.dataTransfer.getData('text/plain') || dragging;
    setDragging(null);
    const record = records.find((candidate) => candidate.id === id);
    if (record !== undefined) void move(record, key);
  }

  return (
    <div className="flex flex-col gap-2">
      {error === null ? null : (
        <div role="alert" data-testid="kanban-error" className="rounded-md border border-danger p-2 text-sm">
          {error}
        </div>
      )}
      <div data-testid="kanban-board" className="flex gap-3 overflow-x-auto pb-2">
        {lanes.map((lane) => {
          const cards = records.filter((record) => laneOf(record) === lane.key);
          const count = countOf(lane.key);
          return (
            <section
              key={lane.key ?? ''}
              data-testid={laneTestId(lane.key)}
              aria-label={lane.label}
              className="flex w-72 shrink-0 flex-col gap-2 rounded-md border border-border bg-muted/40 p-2"
              onDragOver={canMove ? (event) => event.preventDefault() : undefined}
              onDrop={canMove ? (event) => onDrop(event, lane.key) : undefined}
            >
              <h2 className="m-0 flex items-center justify-between gap-2 font-medium text-sm">
                <span>{lane.label}</span>
                {count === undefined ? null : <Badge>{String(count)}</Badge>}
              </h2>
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {cards.map((record) => {
                  const name = displayValue(record, schema);
                  return (
                    <li
                      key={record.id}
                      data-testid={`kanban-card-${record.id}`}
                      draggable={canMove}
                      onDragStart={(event) => {
                        event.dataTransfer.setData('text/plain', record.id);
                        setDragging(record.id);
                      }}
                    >
                      <Card className="flex flex-col gap-1 p-2">
                        <div className="flex items-start justify-between gap-2">
                          <RouteLink
                            route={detailRoute}
                            params={linkParams(record)}
                            className="font-medium text-primary text-sm underline-offset-4 hover:underline"
                          >
                            {name}
                          </RouteLink>
                          {canMove ? (
                            <Menu
                              items={lanes
                                .filter((target) => target.key !== laneOf(record))
                                .map((target) => ({
                                  key: target.key ?? '',
                                  label: target.label,
                                  onSelect: () => void move(record, target.key),
                                }))}
                              trigger={
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  testId={`kanban-move-${record.id}`}
                                  aria-label={t('blocks.kanban.move', { name })}
                                >
                                  <Icon name="ellipsis" />
                                </Button>
                              }
                            />
                          ) : null}
                        </div>
                        {cardFields.map((field) => {
                          const value = fieldValue(record, field.name);
                          const target = typeof value === 'string' ? references.get(field.name)?.get(value) : undefined;
                          return (
                            <div key={field.name} className="flex gap-1 text-muted-fg text-xs">
                              <span>{fieldLabel(field)}</span>
                              <FieldValue
                                field={field}
                                value={value}
                                reference={target}
                                attributes={record.attributes}
                              />
                            </div>
                          );
                        })}
                      </Card>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
