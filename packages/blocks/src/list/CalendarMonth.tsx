/**
 * The calendar mode of a record list (spec p2/28 → Calendar): a month grid on one date field,
 * built without a library. A `DATETIME` falls on its day in the browser's time zone; a `DATE` has
 * no zone. It reads one page of `query.page-size.max-http` records of the visible range. Loaded on
 * first use only.
 */
import { type CollectionSchema, type CollectionSchemaField, fieldValue, type JsonApiResource } from '@kn/sdk';
import { useRecords } from '@kn/sdk/react';
import { Button, Icon, Skeleton, useT } from '@kn/ui';
import { type ReactNode, useMemo, useState } from 'react';
import { BlockError } from '../BlockError.tsx';
import { RouteLink, type RouteParams } from '../context.tsx';
import { displayValue } from '../fields.ts';
import type { Criteria } from './query.ts';

export interface CalendarMonthProps {
  readonly collection: string;
  readonly schema: CollectionSchema;
  readonly dateField: CollectionSchemaField;
  /** `true` for a `DATETIME` (a zoned instant), false for a `DATE`. */
  readonly zoned: boolean;
  /** The list's filters; the visible range is added to them. */
  readonly criteria: Criteria;
  readonly sort: readonly string[];
  /** `query.page-size.max-http`. */
  readonly pageSize: number;
  readonly detailRoute: string;
  readonly linkParams: (record: JsonApiResource) => RouteParams;
  /** For tests: today. */
  readonly today?: Date | undefined;
}

const MAX_CHIPS = 3;

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** `yyyy-mm-dd` of a local date. */
export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The day a value falls on: a `DATETIME` in the local zone, a `DATE` as written. */
export function dayOf(value: unknown, zoned: boolean): string | null {
  if (typeof value !== 'string' || value === '') return null;
  if (!zoned) return /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null;
  const instant = new Date(value);
  return Number.isNaN(instant.getTime()) ? null : dayKey(instant);
}

/** The locale's first day of the week, 1 (Monday) to 7 (Sunday); Monday when the browser cannot say. */
function firstDayOfWeek(): number {
  try {
    const locale = new Intl.Locale(Intl.DateTimeFormat().resolvedOptions().locale) as Intl.Locale & {
      getWeekInfo?: () => { firstDay: number };
      weekInfo?: { firstDay: number };
    };
    return locale.getWeekInfo?.().firstDay ?? locale.weekInfo?.firstDay ?? 1;
  } catch {
    return 1;
  }
}

/** The days of the month's grid: whole weeks from the one holding the 1st to the one holding the last. */
export function monthGrid(year: number, month: number, firstDay: number): Date[] {
  const first = new Date(year, month, 1);
  const lead = (first.getDay() - (firstDay % 7) + 7) % 7;
  const last = new Date(year, month + 1, 0);
  const trail = (6 - ((last.getDay() - (firstDay % 7) + 7) % 7) + 7) % 7;
  const days: Date[] = [];
  for (let offset = -lead; offset < last.getDate() + trail; offset += 1) {
    days.push(new Date(year, month, 1 + offset));
  }
  return days;
}

function instant(date: Date): string {
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/** The range conditions of the visible days, narrower than any of the list's on the same field. */
export function withRange(criteria: Criteria, field: string, from: string, to: string): Criteria {
  const current = criteria[field] ?? {};
  const gte = typeof current.gte === 'string' && current.gte > from ? current.gte : from;
  const lte = typeof current.lte === 'string' && current.lte < to ? current.lte : to;
  return { ...criteria, [field]: { ...current, gte, lte } };
}

export function CalendarMonth({
  collection,
  schema,
  dateField,
  zoned,
  criteria,
  sort,
  pageSize,
  detailRoute,
  linkParams,
  today: now,
}: CalendarMonthProps): ReactNode {
  const t = useT();
  const today = useMemo(() => now ?? new Date(), [now]);
  const [month, setMonth] = useState(() => ({ year: today.getFullYear(), month: today.getMonth() }));
  const [open, setOpen] = useState<string | null>(null);
  const firstDay = useMemo(firstDayOfWeek, []);
  const days = useMemo(() => monthGrid(month.year, month.month, firstDay), [month, firstDay]);
  const start = days[0] ?? today;
  const end = days[days.length - 1] ?? today;
  const range = zoned
    ? [
        instant(new Date(start.getFullYear(), start.getMonth(), start.getDate())),
        instant(new Date(end.getFullYear(), end.getMonth(), end.getDate(), 23, 59, 59)),
      ]
    : [dayKey(start), dayKey(end)];
  const filter = withRange(criteria, dateField.name, range[0] ?? '', range[1] ?? '');
  const list = useRecords(collection, {
    filter,
    sort: sort.length === 0 ? [dateField.name] : sort,
    page: { number: 1, size: pageSize },
  });
  const records = list.data?.data ?? [];
  const total = list.data?.meta.page?.total ?? records.length;
  const byDay = new Map<string, JsonApiResource[]>();
  for (const record of records) {
    const day = dayOf(fieldValue(record, dateField.name), zoned);
    if (day !== null) byDay.set(day, [...(byDay.get(day) ?? []), record]);
  }
  const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
  const title = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(
    new Date(month.year, month.month, 1),
  );
  const dayLabel = new Intl.DateTimeFormat(undefined, { dateStyle: 'full' });
  const weeks: Date[][] = [];
  for (let at = 0; at < days.length; at += 7) weeks.push(days.slice(at, at + 7));
  const step = (by: number): void => {
    setOpen(null);
    setMonth((current) => {
      const date = new Date(current.year, current.month + by, 1);
      return { year: date.getFullYear(), month: date.getMonth() };
    });
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          size="icon"
          testId="calendar-prev"
          aria-label={t('blocks.calendar.previous')}
          onClick={() => step(-1)}
        >
          <Icon name="chevron-left" />
        </Button>
        <Button
          variant="secondary"
          size="sm"
          testId="calendar-today"
          onClick={() => {
            setOpen(null);
            setMonth({ year: today.getFullYear(), month: today.getMonth() });
          }}
        >
          {t('blocks.calendar.today')}
        </Button>
        <Button
          variant="secondary"
          size="icon"
          testId="calendar-next"
          aria-label={t('blocks.calendar.next')}
          onClick={() => step(1)}
        >
          <Icon name="chevron-right" />
        </Button>
        <h2 aria-live="polite" className="m-0 font-medium text-base">
          {title}
        </h2>
      </div>
      {list.isError ? (
        <BlockError error={list.error} onRetry={() => void list.refetch()} what="collection" />
      ) : list.data === undefined ? (
        <Skeleton className="h-96 w-full" />
      ) : (
        <>
          {total > records.length ? (
            <p data-testid="calendar-truncated" className="m-0 text-muted-fg text-sm">
              {t('blocks.calendar.truncated', { shown: records.length, total })}
            </p>
          ) : null}
          <table data-testid="calendar-grid" aria-label={title} className="w-full table-fixed border-collapse text-sm">
            <thead>
              <tr>
                {(weeks[0] ?? []).map((day) => (
                  <th key={day.getDay()} scope="col" className="p-1 font-medium text-muted-fg text-xs">
                    {weekday.format(day)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {weeks.map((week) => (
                <tr key={dayKey(week[0] ?? start)}>
                  {week.map((day) => {
                    const key = dayKey(day);
                    const entries = byDay.get(key) ?? [];
                    const expanded = open === key;
                    const shown = expanded ? entries : entries.slice(0, MAX_CHIPS);
                    const outside = day.getMonth() !== month.month;
                    return (
                      <td
                        key={key}
                        data-testid={`calendar-day-${key}`}
                        aria-label={dayLabel.format(day)}
                        aria-current={key === dayKey(today) ? 'date' : undefined}
                        className={`h-24 border border-border p-1 align-top ${outside ? 'bg-muted/40 text-muted-fg' : ''}`}
                      >
                        <span className="text-xs tabular-nums">{String(day.getDate())}</span>
                        <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
                          {shown.map((record) => (
                            <li key={record.id} className="truncate">
                              <RouteLink
                                route={detailRoute}
                                params={linkParams(record)}
                                className="block truncate rounded-sm bg-primary/10 px-1 text-primary text-xs"
                              >
                                {displayValue(record, schema)}
                              </RouteLink>
                            </li>
                          ))}
                        </ul>
                        {entries.length > MAX_CHIPS && !expanded ? (
                          <button
                            type="button"
                            onClick={() => setOpen(key)}
                            className="text-muted-fg text-xs underline-offset-4 hover:underline"
                          >
                            {t('blocks.calendar.more', { count: entries.length - MAX_CHIPS })}
                          </button>
                        ) : null}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}
