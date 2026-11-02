import { describe, expect, it, vi } from 'vitest';
import { createApiClient } from './http/client.ts';
import {
  createSettingValue,
  deleteSettingValue,
  fetchCollectionDefinition,
  fetchMe,
  revertRecord,
  updateSettingValue,
} from './resources.ts';

const ORIGIN = 'https://app.example.com';
const USER = '0190a000-0000-7000-8000-000000000001';

function reply(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(body === undefined ? null : JSON.stringify({ jsonapi: { version: '1.1' }, ...body }), {
    status,
    headers: { 'Content-Type': 'application/vnd.api+json', ...headers },
  });
}

function setup(...answers: Response[]) {
  const calls: { url: URL; init: RequestInit }[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: new URL(String(input)), init: init ?? {} });
    return answers.shift() ?? new Response(null, { status: 204 });
  });
  return { calls, client: createApiClient({ slug: 'example', origin: ORIGIN, timeoutMs: () => 1000, fetch }) };
}

const permissions = {
  systemPermissions: { API_ACCESS: true },
  objectPermissions: {},
  fieldPermissions: {},
};

const principal = {
  type: 'principals',
  id: USER,
  attributes: {
    email: 'member@example.com',
    displayName: 'Member',
    userType: 'INTERNAL',
    status: 'ACTIVE',
    platformAdmin: false,
  },
  relationships: {
    user: { data: { type: 'users', id: USER } },
    profile: { data: null },
    tenant: { data: { type: 'tenants', id: '0190a000-0000-7000-8000-000000000002' } },
    permissions: {
      data: { type: 'principal-permissions', id: USER },
      links: { related: '/example/api/me/permissions' },
    },
  },
  links: { self: '/example/api/me' },
};

describe('fetchMe', () => {
  it('reads the principal and its included permissions in one call', async () => {
    const { calls, client } = setup(
      reply(200, {
        data: principal,
        included: [
          {
            type: 'principal-permissions',
            id: USER,
            attributes: permissions,
            links: { self: '/example/api/me/permissions' },
          },
        ],
      }),
    );
    const me = await fetchMe(client);
    expect(calls[0]?.url.pathname).toBe('/example/api/me');
    expect(calls[0]?.url.searchParams.get('include')).toBe('permissions');
    expect(me.principal.attributes.email).toBe('member@example.com');
    expect(me.permissions).toEqual(permissions);
  });

  it('refuses an answer without the permissions', async () => {
    const { client } = setup(reply(200, { data: principal }));
    await expect(fetchMe(client)).rejects.toMatchObject({ code: 'INVALID_RESPONSE', status: 200 });
  });
});

describe('fetchCollectionDefinition', () => {
  it('reads the collection-definitions resource and returns its attributes', async () => {
    const { calls, client } = setup(
      reply(200, {
        data: {
          type: 'collection-definitions',
          id: 'a b',
          attributes: { name: 'a b', fields: [] },
          relationships: {
            collection: { data: { type: 'collections', id: 'a b' } },
            fieldRecords: { data: [] },
          },
          links: { self: '/example/api/collection-definitions/a%20b' },
        },
      }),
    );
    expect(await fetchCollectionDefinition(client, 'a b')).toEqual({ name: 'a b', fields: [] });
    expect(calls[0]?.url.pathname).toBe('/example/api/collection-definitions/a%20b');
  });
});

describe('setting values', () => {
  const value = {
    type: 'setting-values',
    id: 'v1',
    attributes: { key: 'ui.http.timeout-ms', scope: 'tenant', value: 10_000 },
    links: { self: '/example/api/admin/setting-values/v1' },
  };

  it('creates, updates and deletes through /api/admin/setting-values', async () => {
    const { calls, client } = setup(
      reply(201, { data: value }, { Location: value.links.self }),
      reply(200, { data: value }),
      new Response(null, { status: 204 }),
    );
    expect(await createSettingValue(client, { key: 'ui.http.timeout-ms', scope: 'tenant', value: 10_000 })).toEqual(
      value,
    );
    await updateSettingValue(client, 'v1', 20_000);
    await deleteSettingValue(client, 'v1');

    expect(calls.map((call) => [call.init.method, call.url.pathname])).toEqual([
      ['POST', '/example/api/admin/setting-values'],
      ['PATCH', '/example/api/admin/setting-values/v1'],
      ['DELETE', '/example/api/admin/setting-values/v1'],
    ]);
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({
      data: { type: 'setting-values', attributes: { key: 'ui.http.timeout-ms', scope: 'tenant', value: 10_000 } },
    });
    expect(JSON.parse(String(calls[1]?.init.body))).toEqual({
      data: { type: 'setting-values', id: 'v1', attributes: { value: 20_000 } },
    });
  });

  it('sends tier only for a tier value', async () => {
    const { calls, client } = setup(reply(201, { data: value }));
    await createSettingValue(client, { key: 'k', scope: 'tier', tier: 'FREE', value: 1 });
    expect(JSON.parse(String(calls[0]?.init.body)).data.attributes).toEqual({
      key: 'k',
      scope: 'tier',
      tier: 'FREE',
      value: 1,
    });
  });
});

describe('revertRecord', () => {
  const revert = {
    type: 'metadata-reverts',
    id: 'v9',
    attributes: { version: 2, newVersion: 5 },
    relationships: { record: { data: { type: 'tasks', id: 't1' } } },
  };
  const record = {
    type: 'tasks',
    id: 't1',
    attributes: { title: 'Old' },
    links: { self: '/example/api/tasks/t1' },
    meta: { etag: '"t1-v5"' },
  };

  it('posts a metadata-reverts resource and reads the record from included', async () => {
    const { calls, client } = setup(reply(201, { data: revert, included: [record] }));
    const result = await revertRecord(client, 'tasks', 't1', 2);
    expect(calls[0]?.url.pathname).toBe('/example/api/tasks/t1/_revert');
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({
      data: { type: 'metadata-reverts', attributes: { version: 2 } },
    });
    expect(result.revert.attributes.newVersion).toBe(5);
    expect(result.record.attributes.title).toBe('Old');
    expect(result.etag).toBe('"t1-v5"');
  });

  it('refuses an answer without the record', async () => {
    const { client } = setup(reply(201, { data: revert }));
    await expect(revertRecord(client, 'tasks', 't1', 2)).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
  });
});
