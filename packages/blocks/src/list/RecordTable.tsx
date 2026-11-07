/**
 * The table of a record list (spec p1/11 → Record list; spec p2/28): sortable headers with
 * numbered levels, the first column sticky on horizontal scroll (C9), and optional group headers.
 */
import { type CollectionSchemaField, fieldValue, type JsonApiResource } from '@kn/sdk';
import { Badge, cn, Icon, Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow, useT } from '@kn/ui';
import { type KeyboardEvent, type MouseEvent, type ReactNode, useState } from 'react';
import { RouteLink, type RouteParams } from '../context.tsx';
import { FieldValue } from '../FieldValue.tsx';
import { isSortable } from '../fields.ts';
import type { ReferenceLabels } from '../hooks.ts';
import type { SortLevel } from './state.ts';

/** The first column stays in place when the table scrolls sideways (spec p2/28 C9). */
export const STICKY_CELL = 'sticky left-0 z-[1] bg-surface';
const STICKY_HEADER = 'sticky left-0 z-20 bg-muted';

export interface TableGroup {
  /** The group's value as text; null groups under "—". */
  readonly key: string | null;
  readonly label: string;
  readonly records: readonly JsonApiResource[];
  /** Undefined while the totals load or when the aggregate refused them. */
  readonly count?: number | undefined;
  readonly sums?: ReadonlyArray<{ readonly label: string; readonly value: string }> | undefined;
}

export interface RecordTableProps {
  readonly label: string;
  readonly shown: readonly CollectionSchemaField[];
  readonly records: readonly JsonApiResource[];
  readonly references: ReferenceLabels;
  readonly detailRoute: string;
  readonly linkParams: (record: JsonApiResource) => RouteParams;
  readonly sort: readonly SortLevel[];
  /** A header's click; `add` when Shift is held (a further sort level). */
  readonly onSort: (field: string, add: boolean) => void;
  /** Numbered badges for the sort levels (the views toolbar's multi-sort). */
  readonly numbered?: boolean;
  readonly actionsLabel?: string | undefined;
  readonly actions?: ((record: JsonApiResource, index: number) => ReactNode) | undefined;
  readonly onOpen: (event: MouseEvent<HTMLTableRowElement>, record: JsonApiResource) => void;
  /** Rows by group, in order; without it the rows are `records`. */
  readonly groups?: readonly TableGroup[] | undefined;
}

export function groupTestId(key: string | null): string {
  return `group-header-${key ?? '—'}`;
}

export function RecordTable({
  label,
  shown,
  records,
  references,
  detailRoute,
  linkParams,
  sort,
  onSort,
  numbered = false,
  actionsLabel,
  actions,
  onOpen,
  groups,
}: RecordTableProps): ReactNode {
  const t = useT();
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set());
  const width = shown.length + (actions === undefined ? 0 : 1);
  let index = -1;
  const row = (record: JsonApiResource): ReactNode => {
    index += 1;
    const at = index;
    return (
      // The first cell's link is the keyboard path to the record; the row click is a mouse shortcut.
      <TableRow
        key={record.id}
        testId={`row-${at}`}
        className="cursor-pointer"
        onClick={(event) => onOpen(event, record)}
      >
        {shown.map((field, column) => {
          const value = fieldValue(record, field.name);
          const target = typeof value === 'string' ? references.get(field.name)?.get(value) : undefined;
          const cell = (
            <FieldValue
              field={field}
              value={value}
              reference={target}
              linkReference={column !== 0}
              attributes={record.attributes}
              diagnostic={record.meta?.formulaErrors?.[field.name]}
              className="inline-block max-w-80 truncate whitespace-nowrap align-middle"
            />
          );
          return (
            <TableCell
              key={field.name}
              className={column === 0 ? STICKY_CELL : undefined}
              title={
                target?.label ??
                (value === null || value === undefined
                  ? undefined
                  : typeof value === 'object'
                    ? JSON.stringify(value)
                    : String(value))
              }
            >
              {column === 0 ? (
                <RouteLink
                  route={detailRoute}
                  params={linkParams(record)}
                  className="font-medium text-primary underline-offset-4 hover:underline"
                >
                  {cell}
                </RouteLink>
              ) : (
                cell
              )}
            </TableCell>
          );
        })}
        {actions === undefined ? null : (
          <TableCell className="whitespace-nowrap py-0 text-right">{actions(record, at)}</TableCell>
        )}
      </TableRow>
    );
  };
  return (
    <Table testId="data-table" aria-label={label} className="min-w-[48rem]">
      <TableHead>
        <tr>
          {shown.map((field, column) => {
            const level = sort.findIndex((candidate) => candidate.field === field.name);
            const text = field.displayName ?? field.name;
            const sticky = column === 0 ? STICKY_HEADER : undefined;
            if (!isSortable(field)) {
              return (
                <TableHeaderCell key={field.name} testId={`header-${field.name}`} className={sticky}>
                  {text}
                </TableHeaderCell>
              );
            }
            return (
              <SortableHeader
                key={field.name}
                field={field.name}
                label={text}
                className={sticky}
                direction={sort[level]?.direction}
                first={level === 0}
                badge={numbered && sort.length > 1 && level >= 0 ? level + 1 : null}
                onSort={onSort}
              />
            );
          })}
          {actions === undefined ? null : (
            <TableHeaderCell>
              <span className="sr-only">{actionsLabel}</span>
            </TableHeaderCell>
          )}
        </tr>
      </TableHead>
      <TableBody>
        {groups === undefined
          ? records.map(row)
          : groups.map((group) => {
              const id = group.key ?? '';
              const closed = collapsed.has(id);
              return [
                <tr key={`group:${id}`} className="bg-muted/60">
                  <td colSpan={width} className={cn('border-border border-b px-3 py-1')}>
                    <button
                      type="button"
                      data-testid={groupTestId(group.key)}
                      aria-expanded={!closed}
                      onClick={() =>
                        setCollapsed((current) => {
                          const next = new Set(current);
                          if (closed) next.delete(id);
                          else next.add(id);
                          return next;
                        })
                      }
                      className="inline-flex items-center gap-2 rounded-sm font-medium text-fg text-sm"
                    >
                      <Icon name={closed ? 'chevron-right' : 'chevron-down'} className="size-3.5" />
                      <span>{group.label}</span>
                      {group.count === undefined ? null : (
                        <Badge>{t('blocks.list.groupCount', { count: group.count })}</Badge>
                      )}
                      {(group.sums ?? []).map((sum) => (
                        <span key={sum.label} className="text-muted-fg text-xs">
                          {t('blocks.list.groupSum', { field: sum.label, sum: sum.value })}
                        </span>
                      ))}
                    </button>
                  </td>
                </tr>,
                ...(closed ? [] : group.records.map(row)),
              ];
            })}
      </TableBody>
    </Table>
  );
}

interface SortableHeaderProps {
  readonly field: string;
  readonly label: string;
  readonly className?: string | undefined;
  readonly direction: 'asc' | 'desc' | undefined;
  /** `aria-sort` goes on the first level only. */
  readonly first: boolean;
  readonly badge: number | null;
  readonly onSort: (field: string, add: boolean) => void;
}

/**
 * A sortable header: a button that sorts; Shift-click or Shift+Enter adds a level. ARIA:
 * `aria-sort` on the first level's header cell.
 */
function SortableHeader({ field, label, className, direction, first, badge, onSort }: SortableHeaderProps): ReactNode {
  const icon = direction === 'asc' ? 'arrow-up' : direction === 'desc' ? 'arrow-down' : 'arrow-up-down';
  const ariaSort = first && direction !== undefined ? (direction === 'asc' ? 'ascending' : 'descending') : 'none';
  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>): void {
    if (event.key === 'Enter' && event.shiftKey) {
      event.preventDefault();
      onSort(field, true);
    }
  }
  return (
    <TableHeaderCell testId={`header-${field}`} aria-sort={ariaSort} className={className}>
      <button
        type="button"
        onClick={(event) => onSort(field, event.shiftKey)}
        onKeyDown={onKeyDown}
        className={cn(
          'inline-flex min-h-6 w-full items-center gap-2 rounded-sm text-left transition-colors hover:text-fg',
          direction !== undefined && 'text-primary',
        )}
      >
        {label}
        <Icon name={icon} className="size-3" />
        {badge === null ? null : (
          <span aria-hidden className="rounded-full bg-primary/15 px-1.5 text-[0.65rem] text-primary tabular-nums">
            {badge}
          </span>
        )}
      </button>
    </TableHeaderCell>
  );
}
