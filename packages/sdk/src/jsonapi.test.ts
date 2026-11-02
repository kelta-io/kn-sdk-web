import { describe, expect, it } from 'vitest';
import { fieldValue, findIncluded, recordPath, recordWrite, resourceBody } from './jsonapi.ts';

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
