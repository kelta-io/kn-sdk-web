import { createTranslate, uiMessages } from '@kn/ui';
import { describe, expect, it } from 'vitest';
import {
  displayValue,
  fromControlValue,
  isEditable,
  listColumns,
  objectPermission,
  toControlValue,
  visibleFields,
} from './fields.ts';
import { blocksMessages } from './messages.ts';
import { ALL_ALLOWED, field, READINGS, TASKS } from './testing/fixtures.ts';

const t = createTranslate({ ...uiMessages, ...blocksMessages });

describe('fields', () => {
  it('shows audit fields last and leaves out hidden ones', () => {
    const names = visibleFields(TASKS, {
      ...ALL_ALLOWED,
      fieldPermissions: { tasks: { notes: 'HIDDEN' } },
    }).map((f) => f.name);
    expect(names[0]).toBe('title');
    expect(names).not.toContain('notes');
    expect(names.slice(-4)).toEqual(['createdAt', 'createdBy', 'updatedAt', 'updatedBy']);
  });

  it('allows a collection missing from objectPermissions', () => {
    expect(objectPermission(ALL_ALLOWED, 'tasks')).toEqual({
      canCreate: true,
      canRead: true,
      canEdit: true,
      canDelete: true,
    });
  });

  it('edits neither system-maintained nor, on update, immutable fields', () => {
    const immutable = field('code', 'STRING', { immutable: true });
    const schema = { ...TASKS, fields: [...TASKS.fields, immutable] };
    expect(isEditable(immutable, schema, ALL_ALLOWED, 'create')).toBe(true);
    expect(isEditable(immutable, schema, ALL_ALLOWED, 'update')).toBe(false);
    expect(isEditable(TASKS.fields[0] ?? immutable, schema, ALL_ALLOWED, 'create')).toBe(false);
    expect(isEditable(immutable, { ...schema, readOnly: true }, ALL_ALLOWED, 'create')).toBe(false);
    expect(
      isEditable(immutable, schema, { ...ALL_ALLOWED, fieldPermissions: { tasks: { code: 'READ_ONLY' } } }, 'create'),
    ).toBe(false);
  });

  it('limits the default columns to the display field and seven others', () => {
    const many = { ...TASKS, fields: [...TASKS.fields, field('extra1', 'STRING'), field('extra2', 'STRING')] };
    const columns = listColumns(many, ALL_ALLOWED, undefined).map((f) => f.name);
    expect(columns).toHaveLength(8);
    expect(columns[0]).toBe('title');
  });

  it('uses the id as the display value without a display field or value', () => {
    expect(displayValue({ type: 'readings', id: 'r1', attributes: {} }, READINGS)).toBe('r1');
    expect(displayValue({ type: 'tasks', id: 't1', attributes: { title: null } }, TASKS)).toBe('t1');
    expect(displayValue({ type: 'tasks', id: 't1', attributes: { title: 'A' } }, TASKS)).toBe('A');
  });

  it('converts control values and checks the field definition', () => {
    const title = field('title', 'STRING', { required: true, maxLength: 3, pattern: '[a-z]+' });
    expect(fromControlValue(title, 'text', '', t)).toEqual({ ok: false, error: 'Title is required' });
    expect(fromControlValue(title, 'text', 'abcd', t)).toEqual({
      ok: false,
      error: 'Title takes at most 3 characters',
    });
    expect(fromControlValue(title, 'text', 'AB', t)).toEqual({
      ok: false,
      error: 'Title does not have the expected format',
    });
    expect(fromControlValue(title, 'text', 'ab', t)).toEqual({ ok: true, value: 'ab' });
    expect(fromControlValue(field('n', 'STRING', { minLength: 2 }), 'text', 'a', t)).toMatchObject({ ok: false });

    const count = field('count', 'INTEGER', { minimum: 1, maximum: 5 });
    expect(fromControlValue(count, 'integer', '', t)).toEqual({ ok: true, value: null });
    expect(fromControlValue(count, 'integer', '2.5', t)).toEqual({ ok: false, error: 'Count must be a whole number' });
    expect(fromControlValue(count, 'integer', '9', t)).toEqual({ ok: false, error: 'Count must be at most 5' });
    expect(fromControlValue(count, 'integer', '0', t)).toEqual({ ok: false, error: 'Count must be at least 1' });
    expect(fromControlValue(count, 'number', 'x', t)).toEqual({ ok: false, error: 'Count must be a number' });

    expect(fromControlValue(field('ok', 'BOOLEAN'), 'checkbox', false, t)).toEqual({ ok: true, value: false });
    expect(fromControlValue(field('j', 'JSON'), 'json', '{"a":1}', t)).toEqual({ ok: true, value: { a: 1 } });
    expect(fromControlValue(field('j', 'JSON'), 'json', '{', t)).toEqual({ ok: false, error: 'J must be valid JSON' });
    expect(fromControlValue(field('d', 'DATE'), 'date', '2026-02-01', t)).toEqual({ ok: true, value: '2026-02-01' });
    expect(fromControlValue(field('r', 'LOOKUP'), 'reference', null, t)).toEqual({ ok: true, value: null });
    // A pattern JavaScript cannot compile is left to the server.
    expect(fromControlValue(field('p', 'STRING', { pattern: '(?<=x' }), 'text', 'y', t)).toEqual({
      ok: true,
      value: 'y',
    });
  });

  it('sends a local date-time as UTC and shows a UTC instant in local time', () => {
    const local = toControlValue('datetime', '2026-01-31T09:30:00Z');
    expect(local).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    const back = fromControlValue(field('at', 'DATETIME'), 'datetime', local, t);
    expect(back).toEqual({ ok: true, value: '2026-01-31T09:30:00.000Z' });
  });

  it('turns field values into control values', () => {
    expect(toControlValue('text', null)).toBe('');
    expect(toControlValue('integer', 3)).toBe('3');
    expect(toControlValue('checkbox', true)).toBe(true);
    expect(toControlValue('reference', '')).toBeNull();
    expect(toControlValue('json', { a: 1 })).toBe('{\n  "a": 1\n}');
  });
});
