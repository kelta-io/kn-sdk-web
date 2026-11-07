import type { CollectionSchemaField, JsonApiResource } from '@kn/sdk';
import { recordKeys, useApi } from '@kn/sdk/react';
import { Badge, Button, ErrorMessage, Icon, Skeleton, useT } from '@kn/ui';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { type ReactNode, useContext, useMemo } from 'react';
import { FieldValue } from './FieldValue.tsx';
import { fieldLabel } from './fields.ts';
import { RecordVersion, useUserLabels } from './RecordActivity.tsx';
import { RecordContext } from './record-page.tsx';

const PAGE_SIZE = 20;

interface VersionList {
  readonly data: readonly JsonApiResource[];
  readonly links?: { readonly next?: string | null };
}

function author(version: JsonApiResource): string | null {
  const related = version.relationships?.changedBy as { readonly data?: { readonly id?: string } | null } | undefined;
  return related?.data?.id ?? null;
}

function summary(version: JsonApiResource, t: ReturnType<typeof useT>): string {
  const { changeType, changedFields } = version.attributes;
  const fields = Array.isArray(changedFields) ? (changedFields as string[]) : [];
  if (changeType === 'CREATED') return t('blocks.activity.created');
  if (changeType === 'DELETED') return t('blocks.activity.deleted');
  return t(fields.length === 1 ? 'blocks.activity.updatedOne' : 'blocks.activity.updatedMany', {
    count: String(fields.length),
    fields: fields.join(', '),
  });
}

/** The record's versions, newest first (R17, R18), or the open one (R19, R20). Read-only. */
export function RecordHistory(): ReactNode {
  const context = useContext(RecordContext);
  const selection = useContext(RecordVersion);
  if (context === null || selection === null) {
    return null;
  }
  return selection.version === null ? (
    <VersionRows collection={context.collection} id={context.record.id} open={selection.open} />
  ) : (
    <VersionDetail
      collection={context.collection}
      id={context.record.id}
      version={selection.version}
      fields={context.fields}
      back={selection.back}
    />
  );
}

function VersionRows({
  collection,
  id,
  open,
}: {
  readonly collection: string;
  readonly id: string;
  readonly open: (version: number) => void;
}): ReactNode {
  const t = useT();
  const client = useApi();
  const pages = useInfiniteQuery({
    queryKey: [...recordKeys.one(client.slug, collection, id), 'history'],
    initialPageParam: 1,
    queryFn: async ({ pageParam, signal }) => {
      const query = [
        ['page[number]', String(pageParam)],
        ['page[size]', String(PAGE_SIZE)],
      ] as const;
      const path = `/api/${encodeURIComponent(collection)}/${encodeURIComponent(id)}/_history` as const;
      return (await client.get<VersionList>(path, { query, signal })).data;
    },
    getNextPageParam: (last, _all, page) => (last.links?.next == null ? undefined : page + 1),
  });
  const rows = useMemo(() => pages.data?.pages.flatMap((page) => page.data) ?? [], [pages.data]);
  const authors = useMemo(() => rows.flatMap((row) => author(row) ?? []), [rows]);
  const label = useUserLabels(authors);
  if (pages.isError) {
    return <ErrorMessage title={t('blocks.history.failed')} onRetry={() => void pages.refetch()} />;
  }
  if (pages.isPending) {
    return <Skeleton className="h-24 w-full" />;
  }
  if (rows.length === 0) {
    return <p className="m-0 text-muted-fg text-sm">{t('blocks.history.empty')}</p>;
  }
  return (
    <div className="flex flex-col gap-1">
      {rows.map((row) => {
        const number = Number(row.attributes.versionNumber);
        const by = author(row);
        const time = row.attributes.createdAt;
        return (
          <button
            key={row.id}
            type="button"
            data-testid="record-version-row"
            onClick={() => open(number)}
            className="flex flex-wrap items-baseline gap-x-3 rounded p-2 text-left text-sm hover:bg-muted"
          >
            <span className="font-medium">{`v${number}`}</span>
            <span className="min-w-0 flex-1">{summary(row, t)}</span>
            {typeof time === 'string' ? (
              <span className="text-muted-fg text-xs">{new Date(time).toLocaleString()}</span>
            ) : null}
            {by === null ? null : <span className="text-muted-fg text-xs">{label(by)}</span>}
          </button>
        );
      })}
      {pages.hasNextPage ? (
        <Button variant="secondary" onClick={() => void pages.fetchNextPage()}>
          {t('blocks.activity.more')}
        </Button>
      ) : null}
    </div>
  );
}

function VersionDetail({
  collection,
  id,
  version,
  fields,
  back,
}: {
  readonly collection: string;
  readonly id: string;
  readonly version: number;
  readonly fields: readonly CollectionSchemaField[];
  readonly back: () => void;
}): ReactNode {
  const t = useT();
  const client = useApi();
  const row = useQuery({
    queryKey: [...recordKeys.one(client.slug, collection, id), 'history', version],
    queryFn: async ({ signal }) => {
      const path = `/api/${encodeURIComponent(collection)}/${encodeURIComponent(id)}/_history/${version}` as const;
      return (await client.get<{ readonly data: JsonApiResource }>(path, { signal })).data.data;
    },
  });
  const backButton = (
    <Button variant="secondary" onClick={back}>
      <Icon name="arrow-left" />
      {t('blocks.history.back')}
    </Button>
  );
  if (row.isError) {
    return (
      <div className="flex flex-col items-start gap-2">
        {backButton}
        <ErrorMessage title={t('blocks.history.failed')} onRetry={() => void row.refetch()} />
      </div>
    );
  }
  if (row.data === undefined) {
    return <Skeleton className="h-24 w-full" />;
  }
  const snapshot = (row.data.attributes.snapshot ?? {}) as Readonly<Record<string, unknown>>;
  const changed = new Set(row.data.attributes.changedFields as readonly string[]);
  return (
    <div data-testid="record-version-detail" className="flex flex-col items-start gap-3">
      {backButton}
      <h3 className="m-0 font-medium text-sm">{`v${version}`}</h3>
      <dl className="m-0 grid w-full gap-x-4 gap-y-1 min-[480px]:grid-cols-[minmax(10rem,12rem)_1fr]">
        {fields.map((field) => (
          <div key={field.name} className="contents">
            <dt className="flex items-center gap-2 font-medium text-muted-fg text-xs min-[480px]:pt-1">
              {fieldLabel(field)}
              {changed.has(field.name) ? (
                <Badge testId="record-version-changed">{t('blocks.history.changed')}</Badge>
              ) : null}
            </dt>
            <dd className="m-0 min-w-0 text-fg min-[480px]:py-1">
              {field.name in snapshot ? (
                <FieldValue field={field} value={snapshot[field.name]} attributes={snapshot} />
              ) : (
                <span className="text-muted-fg">{t('blocks.history.notRecorded')}</span>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
