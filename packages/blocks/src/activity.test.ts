import type { JsonApiResource } from '@kn/sdk';
import { describe, expect, it } from 'vitest';
import {
  type ActivityEntry,
  type ActivitySource,
  mergeActivity,
  sourceRequest,
  stampEntries,
  toEntry,
  toSource,
} from './activity.ts';

function entry(source: string, order: number, time: string | null, key = `${source}:${time}`): ActivityEntry {
  return { key, source, order, time, actor: null };
}

const at = (minute: number): string => `2026-01-01T00:${String(minute).padStart(2, '0')}:00Z`;

const mail: ActivitySource = {
  name: 'email-messages',
  order: 20,
  kind: 'entries',
  path: '/api/notify/email-messages',
  params: { 'filter[record]': '{id}', 'filter[recordType]': '{collection}' },
  timeField: 'createdAt',
  actorField: 'sentBy',
  titleField: 'subject',
};

function row(attributes: Record<string, unknown>, relationships = {}): JsonApiResource {
  return { type: 'x', id: 'r1', attributes, relationships } as unknown as JsonApiResource;
}

describe('mergeActivity', () => {
  it('orders newest first, and equal times by the source order', () => {
    const merged = mergeActivity([
      { source: 'b', entries: [entry('b', 20, at(5)), entry('b', 20, at(1))], more: false },
      { source: 'a', entries: [entry('a', 10, at(5)), entry('a', 10, at(3))], more: false },
    ]);
    expect(merged.entries.map(({ source, time }) => [source, time])).toEqual([
      ['a', at(5)],
      ['b', at(5)],
      ['a', at(3)],
      ['b', at(1)],
    ]);
    expect(merged.holder).toBeNull();
  });

  it('holds back what a later page could reorder, at the low-water mark', () => {
    const merged = mergeActivity([
      { source: 'a', entries: [entry('a', 10, at(9)), entry('a', 10, at(6))], more: true },
      { source: 'b', entries: [entry('b', 20, at(8)), entry('b', 20, at(2))], more: false },
    ]);
    expect(merged.entries.map(({ time }) => time)).toEqual([at(9), at(8), at(6)]);
    expect(merged.holder).toBe('a');
  });

  it('takes the newest last entry among sources with more pages as the mark', () => {
    const merged = mergeActivity([
      { source: 'a', entries: [entry('a', 10, at(9)), entry('a', 10, at(4))], more: true },
      { source: 'b', entries: [entry('b', 20, at(8)), entry('b', 20, at(6))], more: true },
    ]);
    expect(merged.entries.map(({ time }) => time)).toEqual([at(9), at(8), at(6)]);
    expect(merged.holder).toBe('b');
  });

  it('drops no fetched entry once a further page moves the mark down', () => {
    const before = mergeActivity([
      { source: 'a', entries: [entry('a', 10, at(9))], more: true },
      { source: 'b', entries: [entry('b', 20, at(5))], more: false },
    ]);
    expect(before.entries.map(({ time }) => time)).toEqual([at(9)]);
    const after = mergeActivity([
      { source: 'a', entries: [entry('a', 10, at(9)), entry('a', 10, at(3))], more: false },
      { source: 'b', entries: [entry('b', 20, at(5))], more: false },
    ]);
    expect(after.entries.map(({ time }) => time)).toEqual([at(9), at(5), at(3)]);
  });

  it('leaves an entry with no time out, and such a source sets no mark', () => {
    const merged = mergeActivity([
      { source: 'a', entries: [entry('a', 10, null, 'a:1')], more: true },
      { source: 'b', entries: [entry('b', 20, at(5))], more: false },
    ]);
    expect(merged.entries.map(({ key }) => key)).toEqual([`b:${at(5)}`]);
    expect(merged.holder).toBeNull();
  });
});

describe('sourceRequest', () => {
  it('fills both placeholders, encoding the path and leaving the query to the client', () => {
    const versions: ActivitySource = {
      name: 'v',
      order: 1,
      kind: 'versions',
      path: '/api/{collection}/{id}/_history',
      params: {},
    };
    expect(sourceRequest(versions, 'a b', 'x/y').path).toBe('/api/a%20b/x%2Fy/_history');
    expect(sourceRequest(mail, 'tasks', 'r 1').query).toEqual([
      ['filter[record]', 'r 1'],
      ['filter[recordType]', 'tasks'],
    ]);
  });
});

describe('toSource', () => {
  it('refuses a row that does not name the API or a known kind', () => {
    expect(toSource(row({ name: 'a', kind: 'entries', path: 'https://other.example/x' }))).toBeNull();
    expect(toSource(row({ name: 'a', kind: 'other', path: '/api/x' }))).toBeNull();
    expect(toSource(row({ name: 'a', kind: 'entries', path: '/api/x' }))?.params).toEqual({});
  });
});

describe('toEntry', () => {
  it('reads a version, whose time and author may be absent', () => {
    const versions: ActivitySource = { ...mail, kind: 'versions', name: 'v' };
    const shown = toEntry(
      versions,
      row(
        { versionNumber: 2, changeType: 'UPDATED', changedFields: ['title'], createdAt: at(1) },
        { changedBy: { data: { type: 'users', id: 'u1' } } },
      ),
    );
    expect(shown).toMatchObject({ time: at(1), actor: 'u1', version: { number: 2, fields: ['title'] } });
    expect(toEntry(versions, row({ versionNumber: 1, changeType: 'CREATED' }))).toMatchObject({
      time: null,
      actor: null,
    });
  });

  it('reads a generic entry by the fields its row names', () => {
    const shown = toEntry(
      mail,
      row({ createdAt: at(1), subject: 'Hello' }, { sentBy: { data: { type: 'users', id: 'u2' } } }),
    );
    expect(shown).toMatchObject({ time: at(1), title: 'Hello', actor: 'u2' });
  });
});

describe('stampEntries', () => {
  it('shows created and, when it differs, updated; a hidden stamp is absent', () => {
    expect(stampEntries(row({ createdAt: at(1), updatedAt: at(2) })).map(({ stamp }) => stamp)).toEqual([
      'created',
      'updated',
    ]);
    expect(stampEntries(row({ createdAt: at(1), updatedAt: at(1) })).map(({ stamp }) => stamp)).toEqual(['created']);
    expect(stampEntries(row({}))).toEqual([]);
  });
});
