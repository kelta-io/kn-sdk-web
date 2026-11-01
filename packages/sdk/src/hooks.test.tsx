import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ApiProvider, useApi } from './context.tsx';
import {
  recordKeys,
  useCollectionSchema,
  useCreateRecord,
  useDeleteRecord,
  useFieldTypes,
  useRecord,
  useRecords,
  useUpdateRecord,
} from './hooks.ts';
import { createApiClient } from './http/client.ts';

const ORIGIN = 'https://app.example.com';

function reply(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/vnd.api+json', ...headers },
  });
}

function setup(answer: (url: URL, init: RequestInit) => Response) {
  const calls: { url: URL; init: RequestInit }[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    calls.push({ url, init: init ?? {} });
    return answer(url, init ?? {});
  });
  const client = createApiClient({ slug: 'example', origin: ORIGIN, timeoutMs: () => 1000, fetch });
  const queries = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queries}>
      <ApiProvider client={client}>{children}</ApiProvider>
    </QueryClientProvider>
  );
  return { calls, queries, wrapper };
}

const record = { type: 'things', id: 't1', attributes: { name: 'One' } };
const list = { data: [record], meta: { totalCount: 1 }, metadata: {}, links: { self: '', prev: null, next: null } };

describe('hooks', () => {
  it('useApi needs an ApiProvider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => renderHook(() => useApi())).toThrow(/no ApiProvider/);
  });

  it('useRecords reads one page with the query', async () => {
    const { calls, wrapper } = setup(() => reply(200, list));
    const { result } = renderHook(() => useRecords('things', [['sort', 'name']]), { wrapper });
    await waitFor(() => expect(result.current.data?.data).toEqual([record]));
    expect(calls[0]?.url.pathname).toBe('/example/api/things');
    expect(calls[0]?.url.searchParams.get('sort')).toBe('name');
  });

  it('useRecord returns the record with its ETag', async () => {
    const { wrapper } = setup(() => reply(200, { data: record }, { ETag: '"v1"' }));
    const { result } = renderHook(() => useRecord('things', 't1'), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual({ record, etag: '"v1"' }));
  });

  it('useRecord does not retry a 404 itself', async () => {
    const { calls, wrapper } = setup(() =>
      reply(404, { errors: [{ status: '404', code: 'NOT_FOUND', detail: 'x', meta: { requestId: 'r' } }] }),
    );
    const { result } = renderHook(() => useRecord('things', 'missing'), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(calls).toHaveLength(1);
  });

  it('useCollectionSchema reads the schema endpoint', async () => {
    const { calls, wrapper } = setup(() =>
      reply(200, { name: 'things', fields: [] }, { 'Content-Type': 'application/json' }),
    );
    const { result } = renderHook(() => useCollectionSchema('things'), { wrapper });
    await waitFor(() => expect(result.current.data?.name).toBe('things'));
    expect(calls[0]?.url.pathname).toBe('/example/api/collections/things/schema');
  });

  it('useFieldTypes maps type keys to renderer keys', async () => {
    const { wrapper } = setup(() =>
      reply(200, {
        data: [
          { type: 'field-types', id: 'STRING', attributes: { key: 'STRING', displayName: 'Text', renderer: 'text' } },
        ],
        links: { next: null },
      }),
    );
    const { result } = renderHook(() => useFieldTypes(), { wrapper });
    await waitFor(() => expect(result.current.data?.get('STRING')?.renderer).toBe('text'));
  });

  it('useCreateRecord posts the attributes and invalidates the collection', async () => {
    const { calls, queries, wrapper } = setup(() => reply(201, { data: record }));
    const invalidate = vi.spyOn(queries, 'invalidateQueries');
    const { result } = renderHook(() => useCreateRecord('things'), { wrapper });
    await act(() => result.current.mutateAsync({ name: 'One' }));
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({ data: { type: 'things', attributes: { name: 'One' } } });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: recordKeys.collection('example', 'things') });
  });

  it('useUpdateRecord patches with If-Match and stores the answer', async () => {
    const { calls, queries, wrapper } = setup(() => reply(200, { data: record }, { ETag: '"v2"' }));
    const { result } = renderHook(() => useUpdateRecord('things'), { wrapper });
    await act(() => result.current.mutateAsync({ id: 't1', attributes: { name: 'One' }, ifMatch: '"v1"' }));
    expect(calls[0]?.init.method).toBe('PATCH');
    expect(new Headers(calls[0]?.init.headers).get('If-Match')).toBe('"v1"');
    expect(queries.getQueryData(recordKeys.one('example', 'things', 't1'))).toEqual({ record, etag: '"v2"' });
  });

  it('useDeleteRecord sends force=true only when asked', async () => {
    const { calls, wrapper } = setup(() => new Response(null, { status: 204 }));
    const { result } = renderHook(() => useDeleteRecord('things'), { wrapper });
    await act(() => result.current.mutateAsync({ id: 't1', ifMatch: '"v1"' }));
    await act(() => result.current.mutateAsync({ id: 't1', force: true }));
    expect(calls[0]?.url.search).toBe('');
    expect(new Headers(calls[0]?.init.headers).get('If-Match')).toBe('"v1"');
    expect(calls[1]?.url.searchParams.get('force')).toBe('true');
  });
});
