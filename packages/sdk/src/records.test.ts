import { describe, expect, expectTypeOf, it, vi } from 'vitest';
import type { ComponentsRecord } from './generated/core.ts';
import { type ApiClient, createApiClient } from './http/client.ts';
import { ref } from './jsonapi.ts';
import { MAX_PAGES } from './pages.ts';
import type { FormulaDiagnostic, FormulaDiagnosticErrors } from './protocol.ts';
import { records } from './records.ts';
import type { Identifier, ResourceObject, ToOne } from './typed.ts';

type Invoice = ResourceObject<
  'invoices',
  { readonly number: string; readonly status: 'open' | 'paid'; readonly total: number | string | null },
  { readonly account: ToOne<'accounts'> }
>;
interface InvoiceCreate {
  readonly attributes: { readonly number: string; readonly status?: 'open' | 'paid' };
  readonly relationships: { readonly account: Identifier<'accounts'> };
}
interface InvoiceUpdate {
  readonly attributes?: { readonly status?: 'open' | 'paid' };
  readonly relationships?: { readonly account?: Identifier<'accounts'> | null };
}
declare module '@kn/sdk' {
  interface CollectionTypes {
    invoices: { record: Invoice; create: InvoiceCreate; update: InvoiceUpdate };
  }
}
const invoice: Invoice = {
  type: 'invoices',
  id: 'a',
  attributes: { number: 'N-1', status: 'open', total: null },
  meta: { formulaErrors: { total: { code: 'DIVISION_BY_ZERO', message: 'Division by zero' } } },
  relationships: { account: { data: ref('accounts', 'account-1') } },
};
function page(data: readonly Invoice[], next: string | null = null) {
  return {
    data,
    links: { self: '/acme/api/invoices', first: null, last: null, prev: null, next },
    meta: { page: { number: 1, size: 20, total: data.length, totalPages: 1 } },
  };
}
function fixture(responder: (url: URL, init: RequestInit) => unknown = () => ({ data: invoice })) {
  const calls: { url: URL; init: RequestInit }[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input));
    calls.push({ url, init });
    const body = responder(url, init);
    return new Response(body === undefined ? null : JSON.stringify(body), {
      status: body === undefined ? 204 : 200,
      headers: { 'Content-Type': 'application/vnd.api+json', ETag: '"version-1"' },
    });
  });
  const client = createApiClient({ origin: 'https://app.example', slug: 'acme', timeoutMs: () => 1000, fetch });
  return { client, calls };
}

describe('typed record client', () => {
  it('reads lists and sparse records with typed query pairs and ETags', async () => {
    const { client, calls } = fixture(() => page([invoice]));
    const result = await records(client, 'invoices').list({
      fields: { invoices: ['number', 'account'] },
      filter: { status: { eq: 'open' } },
      include: ['account'],
      sort: ['-number'],
    });
    expectTypeOf(result.data[0]?.attributes).toEqualTypeOf<{ readonly number: string } | undefined>();
    expectTypeOf(result.data[0]?.relationships).toEqualTypeOf<{ readonly account: ToOne<'accounts'> } | undefined>();
    expect(result.document.data).toBe(result.data);
    expect(result.etag).toBe('"version-1"');
    expect(calls[0]?.url.searchParams.get('fields[invoices]')).toBe('number,account');
    expect(calls[0]?.url.searchParams.get('filter[status][eq]')).toBe('open');
    expect(calls[0]?.url.searchParams.get('include')).toBe('account');
    expect(calls[0]?.url.searchParams.get('sort')).toBe('-number');
  });
  it('encodes record IDs and narrows get fields', async () => {
    const { client, calls } = fixture();
    const one = await records(client, 'invoices').get('a/b?c', { fields: { invoices: ['status'] } });
    expectTypeOf(one.data.attributes).toEqualTypeOf<{ readonly status: 'open' | 'paid' }>();
    expect(calls[0]?.url.pathname).toBe('/acme/api/invoices/a%2Fb%3Fc');
    expect(one.document.data.id).toBe('a');
  });
  it('retains generated resource diagnostics through typed get/list/sparse responses', async () => {
    const get = fixture(() => ({ data: invoice, included: [invoice] }));
    const single = await records(get.client, 'invoices').get('a', { fields: { invoices: ['total'] } });
    expectTypeOf(single.data.meta?.formulaErrors).toEqualTypeOf<FormulaDiagnosticErrors | undefined>();
    expectTypeOf(single.data.meta?.formulaErrors?.total).toEqualTypeOf<FormulaDiagnostic | undefined>();
    expectTypeOf(single.data.attributes).toEqualTypeOf<{ readonly total: number | string | null }>();
    expect(single.data.attributes.total).toBeNull();
    expect(single.data.meta?.formulaErrors?.total?.code).toBe('DIVISION_BY_ZERO');
    expect(single.document.data.meta).toBe(single.data.meta);
    expect(single.document.included?.[0]?.meta?.formulaErrors?.total?.code).toBe('DIVISION_BY_ZERO');
    const list = fixture(() => page([invoice]));
    const many = await records(list.client, 'invoices').list({ fields: { invoices: ['total'] } });
    expect(many.data[0]?.meta?.formulaErrors?.total?.message).toBe('Division by zero');
    expect(many.document.meta.page.total).toBe(1);
    // This same generated meta contract exists on bundled generated Core records.
    const known = (value: ComponentsRecord): FormulaDiagnostic | undefined => value.meta?.formulaErrors?.computedLabel;
    expectTypeOf(known).returns.toEqualTypeOf<FormulaDiagnostic | undefined>();
  });
  it('unknown collection metadata is optional and stays on its resource', async () => {
    const { client } = fixture(() => ({ data: { ...invoice, type: 'custom-values' } }));
    const result = await records(client, 'custom-values').get('a');
    expectTypeOf(result.data.meta?.formulaErrors).toEqualTypeOf<FormulaDiagnosticErrors | undefined>();
    expect(result.data.meta?.formulaErrors?.total?.code).toBe('DIVISION_BY_ZERO');
    const missing = fixture(() => ({ data: { type: 'custom-values', id: 'a', attributes: {}, relationships: {} } }));
    expect((await records(missing.client, 'custom-values').get('a')).data.meta).toBeUndefined();
  });
  it('writes controlled type/ID and relationship linkage, preserving If-Match', async () => {
    const { client, calls } = fixture();
    const api = records(client, 'invoices');
    const created = await api.create({
      attributes: { number: 'N-1' },
      relationships: { account: ref('accounts', 'account-1') },
    });
    await api.update(
      'a/b',
      { attributes: { status: 'paid' }, relationships: { account: null } },
      { ifMatch: created.etag ?? '', include: ['account'] },
    );
    expect(calls[0]?.init.method).toBe('POST');
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({
      data: {
        type: 'invoices',
        attributes: { number: 'N-1' },
        relationships: { account: { data: ref('accounts', 'account-1') } },
      },
    });
    expect(JSON.parse(String(calls[1]?.init.body))).toEqual({
      data: { type: 'invoices', id: 'a/b', attributes: { status: 'paid' }, relationships: { account: { data: null } } },
    });
    expect(new Headers(calls[1]?.init.headers).get('If-Match')).toBe('"version-1"');
    expect(calls[1]?.url.searchParams.get('include')).toBe('account');
  });
  it('deletes with explicit destructive confirmation and no response body', async () => {
    const { client, calls } = fixture(() => undefined);
    await expect(
      records(client, 'invoices').delete('a/b', { ifMatch: '"v1"', confirmDestructive: true }),
    ).resolves.toBeUndefined();
    expect(calls[0]?.init.method).toBe('DELETE');
    expect(calls[0]?.url.search).toBe('?confirmDestructive=true');
    expect(new Headers(calls[0]?.init.headers).get('If-Match')).toBe('"v1"');
    await records(client, 'invoices').delete('a');
    expect(calls[1]?.url.search).toBe('');
  });
  it('follows next links while preserving their exact query and bounds pages', async () => {
    let count = 0;
    const { client, calls } = fixture(() =>
      page([invoice], ++count === 1 ? '/acme/api/invoices?page[number]=2&opaque=a%2Bb' : null),
    );
    const pages = [];
    for await (const value of records(client, 'invoices').pages({ filter: { status: { eq: 'open' } } }))
      pages.push(value);
    expect(pages).toHaveLength(2);
    expect(calls[1]?.url.search).toBe('?page[number]=2&opaque=a%2Bb');
    const endless = fixture(() => page([], '/acme/api/invoices?page[number]=2'));
    let seen = 0;
    for await (const _page of records(endless.client, 'invoices').pages()) seen += 1;
    expect(seen).toBe(MAX_PAGES);
    expect(endless.calls).toHaveLength(MAX_PAGES);
  });
  it('refuses a foreign next link without fetching it', async () => {
    const { client, calls } = fixture(() => page([], 'https://other.example/acme/api/invoices'));
    await expect(
      (async () => {
        for await (const _page of records(client, 'invoices').pages()) {
          /* consume */
        }
      })(),
    ).rejects.toMatchObject({ kind: 'refused' });
    expect(calls).toHaveLength(1);
  });
  it('keyset-pages by record ID, preserving filters', async () => {
    let count = 0;
    const { client, calls } = fixture(() =>
      ++count === 1 ? page([invoice], '/acme/api/invoices?page[number]=2') : page([{ ...invoice, id: 'b' }]),
    );
    const rows = await records(client, 'invoices').allByKey('id', { status: { eq: 'open' } });
    expectTypeOf(rows).toEqualTypeOf<Invoice[]>();
    expect(rows.map((row) => row.id)).toEqual(['a', 'b']);
    expect(calls[1]?.url.searchParams.get('filter[id][gt]')).toBe('a');
    expect(calls[1]?.url.searchParams.get('filter[status][eq]')).toBe('open');
  });
  it('unknown collections retain the untyped API and invalid names are refused', async () => {
    const { client } = fixture();
    const unknown = await records(client, 'unknown').get('a');
    expectTypeOf(unknown.data).toEqualTypeOf<ResourceObject<'unknown'>>();
    expect(() => records(client, '../unsafe')).toThrow('collection name');
  });
});

// Checked by tsc, never sent to a server: invalid generated writes must be uncallable.
async function typeErrors(client: ApiClient) {
  // @ts-expect-error A read-only core catalog has no create shape.
  await records(client, 'components').create({});
  // @ts-expect-error Immutable invoice number is absent from the update shape.
  await records(client, 'invoices').update('a', { attributes: { number: 'N-2' } });
  await records(client, 'invoices').create({
    attributes: { number: 'N-1' },
    // @ts-expect-error Relationship targets retain their collection type.
    relationships: { account: ref('users', 'a') },
  });
  await records(client, 'invoices').update('a', {
    attributes: { status: 'paid' },
    // @ts-expect-error Resource metadata is a response contract, never a writable envelope.
    meta: { formulaErrors: {} },
  });
  const invalid: FormulaDiagnosticErrors = {
    total: {
      // @ts-expect-error Diagnostic codes come from the generated closed protocol enum.
      code: '#ERROR',
      message: 'Not a typed diagnostic',
    },
  };
  void invalid;
  // @ts-expect-error Known collection fields exclude arbitrary names.
  await records(client, 'invoices').list({ fields: { invoices: ['unknown'] } });
}
void typeErrors;
