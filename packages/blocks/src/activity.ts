import { fieldValue, type JsonApiResource } from '@kn/sdk';
import { type Messages, messagePlaceholders, type Translate } from '@kn/ui';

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
  /** A `ui-messages` key titling each entry (kn-dev spec p3/12 C9); before `titleField`. */
  readonly titleMessage?: string | undefined;
  /** An attribute whose value picks the message `<titleMessage>.<value>`, when that one exists. */
  readonly titleVariant?: string | undefined;
  /** An attribute shown as a second line of text. */
  readonly detailField?: string | undefined;
}

/** An entry's message title: the key, the variant's value and the result's attributes as text. */
export interface EntryMessage {
  readonly key: string;
  readonly variant: string | null;
  readonly values: Readonly<Record<string, string>>;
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
  /** An `entries` result's `titleField`, shown as text. */
  readonly title?: string | undefined;
  /** An `entries` result's `titleMessage`, chosen at render against the catalog (`entryTitle`). */
  readonly message?: EntryMessage | undefined;
  /** An `entries` result's `detailField`, a second line of text. */
  readonly detail?: string | undefined;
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
    titleMessage: text(a.titleMessage) ?? undefined,
    titleVariant: text(a.titleVariant) ?? undefined,
    detailField: text(a.detailField) ?? undefined,
  };
}

/** A value as text: a string, number or boolean; anything else is no text. */
function asText(value: unknown): string | null {
  return typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : null;
}

/** The result's attributes that read as text, for a message's placeholders. */
function textValues(row: JsonApiResource): Readonly<Record<string, string>> {
  const values: Record<string, string> = {};
  for (const [name, value] of Object.entries(row.attributes)) {
    const shown = asText(value);
    if (shown !== null) {
      values[name] = shown;
    }
  }
  return values;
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
  const variant = source.titleVariant === undefined ? null : asText(value(source.titleVariant));
  const detail = text(value(source.detailField));
  return {
    ...base,
    time: text(value(source.timeField)),
    actor: text(value(source.actorField)),
    title: text(value(source.titleField)) ?? undefined,
    ...(source.titleMessage === undefined
      ? {}
      : { message: { key: source.titleMessage, variant, values: textValues(row) } }),
    ...(detail === null ? {} : { detail }),
  };
}

/**
 * An `entries` result's title (kn-dev spec p3/12 C9): the message `<titleMessage>.<variant value>`
 * when the catalog has it, else `<titleMessage>`, each `{name}` filled with the result's attribute
 * as text (a missing one is empty); then the `titleField` value; then the source's name.
 */
export function entryTitle(entry: ActivityEntry, messages: Messages, translate: Translate): string {
  const { message } = entry;
  if (message !== undefined) {
    const keys = [...(message.variant === null ? [] : [`${message.key}.${message.variant}`]), message.key];
    const key = keys.find((candidate) => Object.hasOwn(messages, candidate));
    const found = key === undefined ? undefined : messages[key];
    if (key !== undefined && found !== undefined) {
      const vars: Record<string, string> = {};
      for (const name of messagePlaceholders(found)) {
        vars[name] = Object.hasOwn(message.values, name) ? (message.values[name] ?? '') : '';
      }
      return translate(key, vars);
    }
  }
  return entry.title ?? entry.source;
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
