import { fieldValue, type JsonApiResource } from '@kn/sdk';

/** A row of `activity-sources` (spec p2/30 → Activity sources). */
export interface ActivitySource {
  readonly name: string;
  readonly order: number;
  readonly kind: 'versions' | 'entries';
  readonly path: string;
  readonly params: Readonly<Record<string, string>>;
  readonly timeField?: string | undefined;
  readonly actorField?: string | undefined;
  readonly titleField?: string | undefined;
}

export type ChangeType = 'CREATED' | 'UPDATED' | 'DELETED';

/** One line of the timeline. No `time` (spec p2/30 C10): it stays in the tab and leaves the timeline. */
export interface ActivityEntry {
  readonly key: string;
  readonly source: string;
  readonly order: number;
  readonly time: string | null;
  readonly actor: string | null;
  /** A `versions` result. */
  readonly version?: { readonly number: number; readonly type: ChangeType; readonly fields: readonly string[] };
  /** An `entries` result, shown as text. */
  readonly title?: string | undefined;
  /** The record's own stamp, when it has no versions (R22). */
  readonly stamp?: 'created' | 'updated' | undefined;
}

export interface SourcePages {
  readonly source: string;
  readonly entries: readonly ActivityEntry[];
  /** The last fetched page has a `next` link. */
  readonly more: boolean;
}

export interface MergedActivity {
  /** Newest first; equal times by the source's `order`. */
  readonly entries: readonly ActivityEntry[];
  /** The source to fetch next: the one holding the low-water mark. */
  readonly holder: string | null;
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

function epoch(entry: ActivityEntry): number {
  return Date.parse(entry.time ?? '');
}

function timed(entries: readonly ActivityEntry[]): ActivityEntry[] {
  return entries.filter((entry) => !Number.isNaN(epoch(entry)));
}

/**
 * The row's `path` and `params` for one record. The two values are the only placeholders a row may
 * hold (core-model checks it at package load); the client encodes the query.
 */
export function sourceRequest(
  source: ActivitySource,
  collection: string,
  id: string,
): { readonly path: `/api/${string}`; readonly query: readonly (readonly [string, string])[] } {
  const fill = (value: string, encode: (part: string) => string): string =>
    value.replaceAll('{collection}', encode(collection)).replaceAll('{id}', encode(id));
  return {
    path: fill(source.path, encodeURIComponent) as `/api/${string}`,
    query: Object.entries(source.params).map(([name, value]) => [name, fill(value, (part) => part)] as const),
  };
}

/** A row read from `/api/activity-sources`; a row of an unknown kind is left out. */
export function toSource(row: JsonApiResource): ActivitySource | null {
  const a = row.attributes;
  const name = text(a.name);
  const path = text(a.path);
  if (name === null || path === null || !path.startsWith('/api/') || (a.kind !== 'versions' && a.kind !== 'entries')) {
    return null;
  }
  const params = typeof a.params === 'object' && a.params !== null ? (a.params as Record<string, string>) : {};
  return {
    name,
    order: typeof a.order === 'number' ? a.order : 0,
    kind: a.kind,
    path,
    params,
    timeField: text(a.timeField) ?? undefined,
    actorField: text(a.actorField) ?? undefined,
    titleField: text(a.titleField) ?? undefined,
  };
}

/** A source's result as a timeline entry. */
export function toEntry(source: ActivitySource, row: JsonApiResource): ActivityEntry {
  const base = { key: `${source.name}:${row.id}`, source: source.name, order: source.order };
  if (source.kind === 'versions') {
    const a = row.attributes;
    return {
      ...base,
      time: text(a.createdAt),
      actor: text(fieldValue(row, 'changedBy')),
      version: {
        number: Number(a.versionNumber),
        type: a.changeType as ChangeType,
        fields: Array.isArray(a.changedFields) ? (a.changedFields as string[]) : [],
      },
    };
  }
  const value = (field: string | undefined): unknown => (field === undefined ? null : fieldValue(row, field));
  return {
    ...base,
    time: text(value(source.timeField)),
    actor: text(value(source.actorField)),
    title: text(value(source.titleField)) ?? undefined,
  };
}

/** What an untracked record's own stamps say (R22). A hidden stamp is simply absent. */
export function stampEntries(record: JsonApiResource): ActivityEntry[] {
  const created = text(fieldValue(record, 'createdAt'));
  const updated = text(fieldValue(record, 'updatedAt'));
  const base = { source: 'stamps', order: 0 };
  return [
    ...(created === null
      ? []
      : [
          {
            ...base,
            key: 'stamp:created',
            time: created,
            actor: text(fieldValue(record, 'createdBy')),
            stamp: 'created' as const,
          },
        ]),
    ...(updated === null || updated === created
      ? []
      : [
          {
            ...base,
            key: 'stamp:updated',
            time: updated,
            actor: text(fieldValue(record, 'updatedBy')),
            stamp: 'updated' as const,
          },
        ]),
  ];
}

/**
 * The timeline across sources (spec p2/30 → Activity sources). A later page of a source could
 * belong above an older entry of another, so only entries at or after the low-water mark show: the
 * newest last timed entry among sources with more pages. A source with no timed entry sets no mark
 * and adds nothing.
 */
export function mergeActivity(sources: readonly SourcePages[]): MergedActivity {
  let mark = Number.NEGATIVE_INFINITY;
  let holder: string | null = null;
  for (const { source, entries, more } of sources) {
    const last = timed(entries).at(-1);
    if (more && last !== undefined && epoch(last) > mark) {
      mark = epoch(last);
      holder = source;
    }
  }
  const entries = sources
    .flatMap((source) => timed(source.entries))
    .filter((entry) => epoch(entry) >= mark)
    .sort((a, b) => epoch(b) - epoch(a) || a.order - b.order);
  return { entries, holder };
}
