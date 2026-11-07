/**
 * The list's settings (spec p2/28 → Settings), read from the shell's boot `GET /api/me/settings`,
 * and the user's own `ui.list.mode-choices`, written through `/api/me/setting-values` (spec p2/23).
 */
import { type ApiClient, isApiError, type JsonApiResource } from '@kn/sdk';
import { useApi } from '@kn/sdk/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import type { ClientSettings } from '../context.tsx';
import { isListMode, type ListMode } from './state.ts';

/** Used only when the server serves no such setting; equal to the seeded defaults. */
const FALLBACK_PAGE_SIZES: readonly number[] = [10, 25, 50, 100];
const FALLBACK_MAX_HTTP = 200;
export const MODE_CHOICES = 'ui.list.mode-choices';
/** `ui.list.mode-choices` holds at most this many views (its schema's `maxProperties`). */
const MAX_CHOICES = 500;

function positiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

/** `ui.list.page-sizes`: the pager's options, ascending. */
export function pageSizes(settings: ClientSettings): readonly number[] {
  const value = settings['ui.list.page-sizes'];
  return Array.isArray(value) && value.length > 0 && value.every(positiveInteger)
    ? [...value].sort((a, b) => a - b)
    : FALLBACK_PAGE_SIZES;
}

/** `query.page-size.max-http`: the most records one request may ask for. */
export function maxPageSize(settings: ClientSettings): number {
  const value = settings['query.page-size.max-http'];
  return positiveInteger(value) ? value : FALLBACK_MAX_HTTP;
}

/** `query.page-size.default`: the size the server uses when a request names none. */
export function defaultPageSize(settings: ClientSettings): number | undefined {
  const value = settings['query.page-size.default'];
  return positiveInteger(value) ? value : undefined;
}

export type ModeChoices = Readonly<Record<string, ListMode>>;

function choicesOf(value: unknown): ModeChoices {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return {};
  }
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, ListMode] => isListMode(entry[1])));
}

interface Row {
  readonly id: string;
  readonly value: ModeChoices;
}

const PATH = '/api/me/setting-values';

async function readRow(client: ApiClient): Promise<Row | null> {
  const list = await client.get<{ readonly data: readonly JsonApiResource[] }>(PATH, {
    // kn-core's setting-values routes take `filter[key]` only; `filter[key][eq]` is a 400.
    query: [['filter[key]', MODE_CHOICES]],
  });
  const row = list.data.data.find((item) => item.attributes?.key === MODE_CHOICES);
  return row === undefined ? null : { id: row.id, value: choicesOf(row.attributes?.value) };
}

function withChoice(choices: ModeChoices, viewId: string, mode: ListMode): ModeChoices {
  const { [viewId]: _previous, ...others } = choices;
  const entries = [...Object.entries(others), [viewId, mode] as const];
  // Past the limit the oldest choices go: the newest is last.
  return Object.fromEntries(entries.slice(Math.max(0, entries.length - MAX_CHOICES)));
}

async function patch(client: ApiClient, id: string, value: ModeChoices): Promise<void> {
  await client.patch(`${PATH}/${encodeURIComponent(id)}`, {
    data: { type: 'setting-values', id, attributes: { value } },
  });
}

/** Stores `mode` as the user's choice for `viewId`; the view's row never changes (spec p2/28 R7). */
export async function writeModeChoice(client: ApiClient, viewId: string, mode: ListMode): Promise<ModeChoices> {
  const row = await readRow(client);
  if (row !== null) {
    const value = withChoice(row.value, viewId, mode);
    await patch(client, row.id, value);
    return value;
  }
  const value = withChoice({}, viewId, mode);
  try {
    await client.post(PATH, { data: { type: 'setting-values', attributes: { key: MODE_CHOICES, value } } });
    return value;
  } catch (error) {
    // Another tab stored the first choice meanwhile: merge into it.
    if (!isApiError(error) || error.status !== 409) {
      throw error;
    }
    const stored = await readRow(client);
    if (stored === null) {
      throw error;
    }
    const merged = withChoice(stored.value, viewId, mode);
    await patch(client, stored.id, merged);
    return merged;
  }
}

export interface UseModeChoices {
  readonly choices: ModeChoices;
  choose(viewId: string, mode: ListMode): void;
}

/** The user's mode choices: the boot settings' value, then this session's writes. */
export function useModeChoices(settings: ClientSettings): UseModeChoices {
  const client = useApi();
  const queries = useQueryClient();
  const key = ['kn', client.slug, 'list-mode-choices'];
  const initial = choicesOf(settings[MODE_CHOICES]);
  const current = useQuery({
    queryKey: key,
    queryFn: () => initial,
    initialData: initial,
    staleTime: Number.POSITIVE_INFINITY,
  });
  const choices = current.data;
  const { slug } = client;
  const choose = useCallback(
    (viewId: string, mode: ListMode) => {
      const queryKey = ['kn', slug, 'list-mode-choices'];
      queries.setQueryData<ModeChoices>(queryKey, (previous) => ({ ...previous, [viewId]: mode }));
      writeModeChoice(client, viewId, mode).catch((error: unknown) => {
        console.warn('@kn/blocks: the list mode choice was not saved', error);
      });
    },
    [client, queries, slug],
  );
  return { choices, choose };
}
