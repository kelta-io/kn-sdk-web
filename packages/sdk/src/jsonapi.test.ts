import { describe, expect, it } from 'vitest';
import {
  etagOf,
  fieldValue,
  findIncluded,
  includedIndex,
  recordPath,
  recordWrite,
  ref,
  related,
  resourceBody,
} from './jsonapi.ts';

const record = {
  type: 'tasks',
  id: 't1',
  attributes: { title: 'A', done: false, empty: null },
  relationships: {
    owner: { data: { type: 'people', id: 'p1' } },
    reviewer: { data: null },
    subtasks: { links: { related: '/example/api/subtasks?filter%5Btask%5D%5Beq%5D=t1' } },
  },
  links: { self: '/example/api/tasks/t1' },
};

describe('fieldValue', () => {
  it('reads an attribute, or a to-one relationship as its target id', () => {
    expect(fieldValue(record, 'title')).toBe('A');
    expect(fieldValue(record, 'done')).toBe(false);
    expect(fieldValue(record, 'empty')).toBeNull();
    expect(fieldValue(record, 'owner')).toBe('p1');
    expect(fieldValue(record, 'reviewer')).toBeNull();
  });

  it('is undefined for a to-many relationship or a field the record does not have', () => {
    expect(fieldValue(record, 'subtasks')).toBeUndefined();
    expect(fieldValue(record, 'missing')).toBeUndefined();
  });
});

describe('recordWrite', () => {
  const fields = [{ name: 'title' }, { name: 'owner', reference: { target: 'people' } }] as const;

  it('sends reference fields as relationships to their target', () => {
    expect(recordWrite(fields as never, { title: 'B', owner: 'p2' })).toEqual({
      attributes: { title: 'B' },
      relationships: { owner: { type: 'people', id: 'p2' } },
    });
  });

  it('clears a reference with null or an empty string', () => {
    expect(recordWrite(fields as never, { owner: null }).relationships).toEqual({ owner: null });
    expect(recordWrite(fields as never, { owner: '' }).relationships).toEqual({ owner: null });
  });

  it('has no relationships member without a reference value', () => {
    expect(recordWrite(fields as never, { title: 'B' })).toEqual({ attributes: { title: 'B' } });
  });
});

describe('resourceBody', () => {
  it('wraps each relationship in data, and sends an id only for an update', () => {
    expect(resourceBody('tasks', { attributes: { title: 'B' }, relationships: { owner: null } })).toEqual({
      data: { type: 'tasks', attributes: { title: 'B' }, relationships: { owner: { data: null } } },
    });
    expect(resourceBody('tasks', { attributes: {} }, 't1')).toEqual({
      data: { type: 'tasks', id: 't1', attributes: {} },
    });
  });
});

describe('findIncluded', () => {
  it('finds a resource by type and id', () => {
    const document = { included: [{ type: 'people', id: 'p1' }] };
    expect(findIncluded(document, 'people', 'p1')).toEqual({ type: 'people', id: 'p1' });
    expect(findIncluded(document, 'people', 'p2')).toBeUndefined();
    expect(findIncluded({}, 'people', 'p1')).toBeUndefined();
  });
});

describe('recordPath', () => {
  it('encodes the id', () => {
    expect(recordPath('tasks')).toBe('/api/tasks');
    expect(recordPath('tasks', 'a/b')).toBe('/api/tasks/a%2Fb');
  });
});

describe('typed document relationships', () => {
  const owner = { type: 'people', id: 'p1', attributes: { name: 'Worker' }, relationships: {} } as const;
  const first = { type: 'tasks', id: 't1', attributes: {}, relationships: {} } as const;
  const second = { type: 'tasks', id: 't2', attributes: {}, relationships: {} } as const;
  const task = {
    type: 'tasks',
    id: 't0',
    attributes: {},
    relationships: {
      owner: { data: ref('people', 'p1') },
      absent: { data: ref('people', 'missing') },
      cleared: { data: null },
      children: { data: [ref('tasks', 't1'), ref('tasks', 't2')] },
      incomplete: { data: [ref('tasks', 't1'), ref('tasks', 'missing')] },
      empty: { data: [] },
    },
  } as const;
  const document = { data: [task, first], included: [owner, second] };

  it('indexes primary and included data without conflating identities', () => {
    const index = includedIndex(document);
    expect(index.get('tasks')?.get('t0')).toBe(task);
    expect(index.get('people')?.get('p1')).toBe(owner);
    expect(includedIndex({ data: null }).size).toBe(0);
    const a = { ...owner, type: 'a:b', id: 'c' };
    const b = { ...owner, type: 'a', id: 'b:c' };
    const separate = includedIndex({ data: a, included: [b] });
    expect(separate.get('a:b')?.get('c')).toBe(a);
    expect(separate.get('a')?.get('b:c')).toBe(b);
  });

  it('resolves to-one and to-many linkage from both primary and included resources', () => {
    expect(related(document, task, 'owner')).toBe(owner);
    expect(related(document, task, 'children')).toEqual([first, second]);
    expect(related(document, task, 'empty')).toEqual([]);
    expect(related(document, task, 'absent')).toBeUndefined();
    expect(related(document, task, 'cleared')).toBeUndefined();
    expect(related(document, task, 'incomplete')).toBeUndefined();
  });

  it('prefers primary data and resolves a single-resource document', () => {
    const oldOwner = { ...owner, attributes: { name: 'Old' } };
    const index = includedIndex({ data: owner, included: [oldOwner] });
    expect(index.get('people')?.get('p1')).toBe(owner);
    expect(related({ data: task, included: [owner] }, task, 'owner')).toBe(owner);
  });
});

describe('etagOf', () => {
  it('is the quoted unpadded base64url of updatedAt', () => {
    const updatedAt = '2026-01-15T09:01:00.000Z';
    const expected = Buffer.from(updatedAt).toString('base64url');
    expect(etagOf(updatedAt)).toBe(`"${expected}"`);
    expect(etagOf(updatedAt)).toMatch(/^"[A-Za-z0-9_-]+"$/);
  });
});
