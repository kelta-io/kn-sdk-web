import { fetchAllByKey, isApiError, type JsonApiResource } from '@kn/sdk';
import { recordKeys, recordsQuery, useApi } from '@kn/sdk/react';
import { Button, ErrorMessage, Skeleton, useMessages, useT } from '@kn/ui';
import { skipToken, useQueries, useQuery } from '@tanstack/react-query';
import { createContext, type MouseEvent, type ReactNode, useContext, useMemo, useState } from 'react';
import {
  type ActivityEntry,
  type ActivitySource,
  entryTitle,
  mergeActivity,
  type SourcePages,
  sourceRequest,
  stampEntries,
  toEntry,
  toSource,
} from './activity.ts';
import { RecordContext } from './record-page.tsx';

const PAGE_SIZE = 20;
const STEP = 5;
const NO_PAGES: Readonly<Record<string, number>> = {};
const NO_SOURCES: readonly ActivitySource[] = [];

/** The open version of the record's History tab, shared with the timeline's links (R20, R23). */
export interface RecordVersionSelection {
  readonly version: number | null;
  open(version: number): void;
  back(): void;
}

export const RecordVersion = createContext<RecordVersionSelection | null>(null);

interface SourceList {
  readonly data: readonly JsonApiResource[];
  readonly links?: { readonly next?: string | null };
}

/** A source that is not this reader's is left out silently; only another failure tells (C11). */
function isNotYours(error: unknown): boolean {
  return isApiError(error) && (error.status === 401 || error.status === 403 || error.status === 404);
}

/** The display names of `ids`; a reader who may not read users sees the ids (R18). */
export function useUserLabels(ids: readonly string[]): (id: string) => string {
  const client = useApi();
  const unique = useMemo(() => [...new Set(ids)].sort(), [ids]);
  const users = useQuery({
    ...(unique.length === 0
      ? { queryKey: [...recordKeys.all(client.slug), 'no-users'], queryFn: skipToken }
      : recordsQuery(client, 'users', { filter: { id: { in: unique } }, page: { number: 1, size: unique.length } })),
    retry: false,
  });
  return useMemo(() => {
    const labels = new Map<string, string>();
    for (const row of (users.data?.data ?? []) as readonly JsonApiResource[]) {
      const { firstName, lastName, email } = row.attributes;
      const name = [firstName, lastName].filter((part) => typeof part === 'string' && part !== '').join(' ');
      labels.set(row.id, name !== '' ? name : typeof email === 'string' ? email : row.id);
    }
    return (id: string) => labels.get(id) ?? id;
  }, [users.data]);
}

interface Activity {
  readonly loading: boolean;
  readonly failed: boolean;
  readonly entries: readonly ActivityEntry[];
  readonly holder: string | null;
  fetchMore(source: string): void;
}

/**
 * Every source of one record, one page each until the block asks for more. Called only below the
 * record's own read (spec p2/30 → Mail): `RecordContext` exists once that read succeeded.
 */
function useActivity(collection: string, record: JsonApiResource, tracked: boolean): Activity {
  const client = useApi();
  const [pages, setPages] = useState(NO_PAGES);
  const rows = useQuery({
    queryKey: [...recordKeys.all(client.slug), 'activity-sources'],
    queryFn: ({ signal }) => fetchAllByKey(client, '/api/activity-sources', 'name', [], { signal }),
    retry: false,
  });
  const sources = useMemo(
    () =>
      (rows.data ?? NO_SOURCES)
        .flatMap((row) => {
          const source = 'attributes' in row ? toSource(row as JsonApiResource) : null;
          return source === null ? [] : [source];
        })
        .filter((source) => source.kind !== 'versions' || tracked),
    [rows.data, tracked],
  );
  const wanted = sources.flatMap((source) =>
    Array.from({ length: pages[source.name] ?? 1 }, (_, index) => ({ source, page: index + 1 })),
  );
  const results = useQueries({
    queries: wanted.map(({ source, page }) => ({
      queryKey: [...recordKeys.one(client.slug, collection, record.id), 'activity', source.name, page],
      queryFn: async ({ signal }: { readonly signal: AbortSignal }) => {
        const { path, query } = sourceRequest(source, collection, record.id);
        const size = [
          ['page[number]', String(page)],
          ['page[size]', String(PAGE_SIZE)],
        ] as const;
        return (await client.get<SourceList>(path, { query: [...query, ...size], signal })).data;
      },
      retry: false,
    })),
  });
  const merged = useMemo(() => {
    const bySource: SourcePages[] = sources.map((source) => {
      const own = wanted.flatMap(({ source: of }, index) => (of === source ? [results[index]] : []));
      const last = own.at(-1)?.data;
      return {
        source: source.name,
        entries: own.flatMap((result) => (result?.data?.data ?? []).map((row) => toEntry(source, row))),
        more: last?.links?.next != null,
      };
    });
    return mergeActivity(
      tracked ? bySource : [...bySource, { source: 'stamps', entries: stampEntries(record), more: false }],
    );
  }, [sources, wanted, results, tracked, record]);
  const errors = [rows.error, ...results.map((result) => result.error)];
  return {
    loading: rows.isPending || results.some((result) => result.isPending),
    failed: errors.some((error) => error !== null && !isNotYours(error)),
    entries: merged.entries,
    holder: merged.holder,
    fetchMore: (source) => setPages((current) => ({ ...current, [source]: (current[source] ?? 1) + 1 })),
  };
}

function formatted(time: string | null): string {
  return time === null ? '' : new Date(time).toLocaleString();
}

function Entry({ entry, author }: { readonly entry: ActivityEntry; readonly author: string | null }): ReactNode {
  const t = useT();
  const messages = useMessages();
  const selection = useContext(RecordVersion);
  const { version } = entry;
  const label =
    version === undefined
      ? entry.stamp === undefined
        ? entryTitle(entry, messages, t)
        : t(`blocks.activity.${entry.stamp}`)
      : version.type === 'UPDATED'
        ? t(version.fields.length === 1 ? 'blocks.activity.updatedOne' : 'blocks.activity.updatedMany', {
            count: String(version.fields.length),
            fields: version.fields.join(', '),
          })
        : t(version.type === 'CREATED' ? 'blocks.activity.created' : 'blocks.activity.deleted');
  function open(event: MouseEvent<HTMLAnchorElement>): void {
    if (version !== undefined && selection !== null) {
      event.preventDefault();
      selection.open(version.number);
    }
  }
  return (
    <li data-testid="activity-entry" className="flex flex-col gap-0.5 text-sm">
      {version === undefined ? (
        <span>{label}</span>
      ) : (
        <a href={`?tab=history&version=${version.number}`} onClick={open} className="text-primary hover:underline">
          {label}
        </a>
      )}
      {entry.detail === undefined ? null : <span className="whitespace-pre-line break-words">{entry.detail}</span>}
      <span className="text-muted-fg text-xs">
        {[author, formatted(entry.time)].filter((part) => part !== null && part !== '').join(' · ')}
      </span>
    </li>
  );
}

/**
 * The record's activity, newest first across `activity-sources` (R21–R24): versions when the
 * collection tracks them, else the record's stamps, and every other source the reader may read.
 */
export function RecordActivity(): ReactNode {
  const context = useContext(RecordContext);
  return context === null || context.schema.systemCollection ? null : (
    <Timeline
      key={context.record.id}
      collection={context.collection}
      record={context.record}
      tracked={context.schema.trackHistory === true}
    />
  );
}

function Timeline({
  collection,
  record,
  tracked,
}: {
  readonly collection: string;
  readonly record: JsonApiResource;
  readonly tracked: boolean;
}): ReactNode {
  const t = useT();
  const activity = useActivity(collection, record, tracked);
  const [shown, setShown] = useState(STEP);
  const visible = activity.entries.slice(0, shown);
  const authors = useMemo(() => visible.flatMap(({ actor }) => (actor === null ? [] : [actor])), [visible]);
  const author = useUserLabels(authors);
  const hidden = activity.entries.length > shown;
  function more(): void {
    if (!hidden && activity.holder !== null) {
      activity.fetchMore(activity.holder);
    }
    setShown((current) => current + STEP);
  }
  return (
    <section data-testid="record-activity" aria-label={t('blocks.activity.title')} className="flex flex-col gap-2">
      <h2 className="m-0 font-medium text-sm">{t('blocks.activity.title')}</h2>
      {activity.failed ? <ErrorMessage title={t('blocks.activity.partial')} /> : null}
      {activity.loading && activity.entries.length === 0 ? (
        <Skeleton className="h-16 w-full" />
      ) : activity.entries.length === 0 ? (
        <p className="m-0 text-muted-fg text-sm">{t('blocks.activity.empty')}</p>
      ) : (
        <ol className="m-0 flex list-none flex-col gap-2 p-0">
          {visible.map((entry) => (
            <Entry key={entry.key} entry={entry} author={entry.actor === null ? null : author(entry.actor)} />
          ))}
        </ol>
      )}
      {hidden || activity.holder !== null ? (
        <Button variant="secondary" onClick={more}>
          {t('blocks.activity.more')}
        </Button>
      ) : null}
    </section>
  );
}
