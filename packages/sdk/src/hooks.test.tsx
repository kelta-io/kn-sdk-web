import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, expectTypeOf, it, vi } from 'vitest';
import { createApiClient } from './http/client.ts';
import {
  ApiProvider,
  recordKeys,
  useApi,
  useCollectionDefinition,
  useCreateRecord,
  useDeleteRecord,
  useFieldTypes,
  useRecord,
  useRecords,
  useUpdateRecord,
} from './react.ts';

const ORIGIN = 'https://app.example.com';

function reply(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/vnd.api+json', ...headers },
  });
}

function setup(answer: (url: URL, init: RequestInit) => Response | Promise<Response>) {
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

const record = {
  type: 'things',
  id: 't1',
  attributes: { name: 'One' },
  relationships: { owner: { data: { type: 'people', id: 'p1' } } },
  links: { self: '/example/api/things/t1' },
};
const self = '/example/api/things?page%5Bnumber%5D=1';
const list = {
  jsonapi: { version: '1.1' },
  data: [record],
  meta: { page: { number: 1, size: 20, total: 1, totalPages: 1 } },
  links: { self, first: self, last: self, prev: null, next: null },
};

describe('hooks', () => {
  it('useApi needs an ApiProvider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => renderHook(() => useApi())).toThrow(/no ApiProvider/);
  });

  it('useRecords reads one page with the query', async () => {
    const { calls, wrapper } = setup(() => reply(200, list));
    const { result } = renderHook(() => useRecords('things', { sort: ['name'] }), { wrapper });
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

  it('useRecords keeps meta.page and the links', async () => {
    const { wrapper } = setup(() => reply(200, list));
    const { result } = renderHook(() => useRecords('things'), { wrapper });
    await waitFor(() => expect(result.current.data?.meta.page.total).toBe(1));
    expect(result.current.data?.links.first).toBe(self);
  });

  it('useCollectionDefinition reads the collection-definitions resource', async () => {
    const { calls, wrapper } = setup(() =>
      reply(200, {
        data: {
          type: 'collection-definitions',
          id: 'things',
          attributes: { name: 'things', fields: [] },
          relationships: {
            collection: { data: { type: 'collections', id: 'things' } },
            fieldRecords: { data: [] },
          },
          links: { self: '/example/api/collection-definitions/things' },
        },
      }),
    );
    const { result } = renderHook(() => useCollectionDefinition('things'), { wrapper });
    await waitFor(() => expect(result.current.data?.name).toBe('things'));
    expect(calls[0]?.url.pathname).toBe('/example/api/collection-definitions/things');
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

  it('useCreateRecord posts attributes and relationships and invalidates the collection', async () => {
    const { calls, queries, wrapper } = setup(() => reply(201, { data: record }, { Location: record.links.self }));
    const invalidate = vi.spyOn(queries, 'invalidateQueries');
    const { result } = renderHook(() => useCreateRecord('things'), { wrapper });
    const created = await act(() =>
      result.current.mutateAsync({
        attributes: { name: 'One' },
        relationships: { owner: { type: 'people', id: 'p1' } },
      }),
    );
    expect(created.location).toBe('/example/api/things/t1');
    expect(new Headers(calls[0]?.init.headers).get('Content-Type')).toBe('application/vnd.api+json');
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({
      data: {
        type: 'things',
        attributes: { name: 'One' },
        relationships: { owner: { data: { type: 'people', id: 'p1' } } },
      },
    });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: recordKeys.collection('example', 'things') });
  });

  it('useUpdateRecord patches with If-Match and stores the answer', async () => {
    const { calls, queries, wrapper } = setup(() => reply(200, { data: record }, { ETag: '"v2"' }));
    const { result } = renderHook(() => useUpdateRecord('things'), { wrapper });
    await act(() => result.current.mutateAsync({ id: 't1', attributes: { name: 'One' }, ifMatch: '"v1"' }));
    expect(calls[0]?.init.method).toBe('PATCH');
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({
      data: { type: 'things', id: 't1', attributes: { name: 'One' } },
    });
    expect(new Headers(calls[0]?.init.headers).get('If-Match')).toBe('"v1"');
    expect(queries.getQueryData(recordKeys.one('example', 'things', 't1'))).toEqual({ record, etag: '"v2"' });
  });

  it('useDeleteRecord sends confirmDestructive=true only when asked', async () => {
    const { calls, wrapper } = setup(() => new Response(null, { status: 204 }));
    const { result } = renderHook(() => useDeleteRecord('things'), { wrapper });
    await act(() => result.current.mutateAsync({ id: 't1', ifMatch: '"v1"' }));
    await act(() => result.current.mutateAsync({ id: 't1', confirmDestructive: true }));
    expect(calls[0]?.url.search).toBe('');
    expect(new Headers(calls[0]?.init.headers).get('If-Match')).toBe('"v1"');
    expect(calls[1]?.url.searchParams.get('confirmDestructive')).toBe('true');
  });
});

// Compile-only misuse checks: generated types must survive the hook boundary.
function useTypeErrors() {
  const create = useCreateRecord('components');
  // @ts-expect-error Core catalogs cannot be created by callers.
  create.mutate({});
  const update = useUpdateRecord('invoices');
  // @ts-expect-error Immutable number is absent from the update shape.
  update.mutate({ id: 'i1', attributes: { number: 'changed' } });
  const invoice = useCreateRecord('invoices');
  // @ts-expect-error A relationship target must retain its generated collection type.
  invoice.mutate({ attributes: { number: 'N-1' }, relationships: { account: { type: 'users', id: 'u1' } } });
  // @ts-expect-error A generated query excludes unknown sort fields.
  useRecords('invoices', { sort: ['unknown'] });
  // @ts-expect-error A generated sparse fieldset excludes unknown fields.
  useRecord('invoices', 'i1', { fields: { invoices: ['unknown'] } });
}
void useTypeErrors;

describe('typed record hooks', () => {
  it('narrows sparse list and record attributes and sends includes', async () => {
    const invoice = { type: 'invoices', id: 'i1', attributes: { number: 'N-1' }, relationships: {} };
    const { wrapper, calls } = setup((url) =>
      reply(200, url.pathname.endsWith('/i1') ? { data: invoice } : { ...list, data: [invoice] }),
    );
    const { result } = renderHook(
      () => ({
        many: useRecords('invoices', { fields: { invoices: ['number'] }, include: ['account'] }),
        one: useRecord('invoices', 'i1', { fields: { invoices: ['number'] } }),
      }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.many.isSuccess && result.current.one.isSuccess).toBe(true));
    expectTypeOf(result.current.many.data?.data[0]?.attributes).toEqualTypeOf<
      { readonly number: string } | undefined
    >();
    expectTypeOf(result.current.one.data?.record.attributes).toEqualTypeOf<{ readonly number: string } | undefined>();
    expect(result.current.one.data?.record.attributes).toEqual({ number: 'N-1' });
    expect(calls[0]?.url.searchParams.get('include')).toBe('account');
    expect(calls.every((call) => call.url.searchParams.get('fields[invoices]') === 'number')).toBe(true);
  });

  it('keeps full and sparse single-record cache entries separate', async () => {
    const { wrapper, calls } = setup((url) =>
      reply(200, { data: { ...record, attributes: url.searchParams.has('fields[things]') ? {} : record.attributes } }),
    );
    const { result } = renderHook(
      () => ({ full: useRecord('things', 't1'), sparse: useRecord('things', 't1', { fields: { things: ['id'] } }) }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.full.isSuccess && result.current.sparse.isSuccess).toBe(true));
    expect(calls).toHaveLength(2);
    expect(result.current.full.data?.record.attributes).toEqual({ name: 'One' });
    expect(result.current.sparse.data?.record.attributes).toEqual({});
  });

  it('cancels the underlying record request when React Query cancels', async () => {
    const { wrapper, calls, queries } = setup(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), {
            once: true,
          });
        }),
    );
    renderHook(() => useRecords('things'), { wrapper });
    await waitFor(() => expect(calls).toHaveLength(1));
    await act(() => queries.cancelQueries({ queryKey: recordKeys.collection('example', 'things') }));
    expect(calls[0]?.init.signal?.aborted).toBe(true);
    expect(calls).toHaveLength(1);
  });
});

it('global option writes invalidate resolved definition metadata only in the current tenant', async () => {
  const updated = {
    type: 'global-picklists',
    id: 'g1',
    attributes: { name: 'status', values: [{ value: 'open', label: 'Available' }] },
    relationships: {},
    links: { self: '/example/api/global-picklists/g1' },
  };
  const { wrapper, queries } = setup(() => reply(200, { data: updated }));
  const current = recordKeys.schema('example', 'tickets');
  const other = recordKeys.schema('other', 'tickets');
  queries.setQueryData(current, { fields: [] });
  queries.setQueryData(other, { fields: [] });
  const { result } = renderHook(() => useUpdateRecord('global-picklists'), { wrapper });
  await act(() =>
    result.current.mutateAsync({ id: 'g1', attributes: { values: [{ value: 'open', label: 'Available' }] } }),
  );
  expect(queries.getQueryState(current)?.isInvalidated).toBe(true);
  expect(queries.getQueryState(other)?.isInvalidated).toBe(false);
});

it('field catalog storage and multiplicity do not follow custom display formatters', async () => {
  const { wrapper } = setup(() =>
    reply(200, {
      data: [
        {
          type: 'field-types',
          id: 'MONEY_TEXT',
          attributes: {
            key: 'MONEY_TEXT',
            renderer: 'text',
            formatter: 'phone',
            storageType: 'decimal',
            storageConfig: { many: false },
          },
        },
        {
          type: 'field-types',
          id: 'SET',
          attributes: { key: 'SET', renderer: 'text', storageType: 'uuid', storageConfig: { many: true } },
        },
        { type: 'field-types', id: 'OLD', attributes: { key: 'OLD', renderer: 'number' } },
        { type: 'field-types', id: 'BAD', attributes: { key: 'BAD', renderer: 'number', storageType: 'invented' } },
      ],
      links: { next: null },
    }),
  );
  const { result } = renderHook(() => useFieldTypes(), { wrapper });
  await waitFor(() => expect(result.current.data?.get('MONEY_TEXT')?.storageType).toBe('decimal'));
  expect(result.current.data?.get('MONEY_TEXT')?.formatter).toBe('phone');
  expect(result.current.data?.get('MONEY_TEXT')?.many).toBe(false);
  expect(result.current.data?.get('SET')?.many).toBe(true);
  expect(result.current.data?.get('OLD')?.storageType).toBeUndefined();
  expect(result.current.data?.get('OLD')?.many).toBeUndefined();
  expect(result.current.data?.get('BAD')?.storageType).toBeUndefined();
});
