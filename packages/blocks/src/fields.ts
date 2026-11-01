/**
 * Field rules the blocks share (spec p1/11 → Page components): which fields show, which are
 * editable, the display value of a record, and the conversion between a field's JSON value
 * and its control's value.
 */
import type { CollectionSchema, CollectionSchemaField, JsonApiResource, MePermissions } from '@kn/sdk';
import type { Translate } from '@kn/ui';

/** The four audit attributes every user collection serves (spec p1/08 R7). */
export const AUDIT_FIELDS: readonly string[] = ['createdAt', 'createdBy', 'updatedAt', 'updatedBy'];

export function isAuditField(field: CollectionSchemaField): boolean {
  return AUDIT_FIELDS.includes(field.name);
}

export function fieldLabel(field: CollectionSchemaField): string {
  return field.displayName ?? field.name;
}

export function collectionLabel(schema: CollectionSchema): string {
  return schema.displayName ?? schema.name;
}

/** A record's display value: its display field's value, else its `id` (finding 20). */
export function displayValue(record: JsonApiResource, schema: CollectionSchema | undefined): string {
  const field = schema?.displayField;
  if (field === null || field === undefined) {
    return record.id;
  }
  const value = record.attributes[field];
  return value === null || value === undefined || value === '' ? record.id : String(value);
}

export interface ObjectPermission {
  readonly canCreate: boolean;
  readonly canRead: boolean;
  readonly canEdit: boolean;
  readonly canDelete: boolean;
}

const ALL_ALLOWED: ObjectPermission = { canCreate: true, canRead: true, canEdit: true, canDelete: true };

/** A collection missing from `objectPermissions` is all-allowed (spec p1/06 R27). */
export function objectPermission(permissions: MePermissions, collection: string): ObjectPermission {
  return permissions.objectPermissions[collection] ?? ALL_ALLOWED;
}

/** A field missing from `fieldPermissions` is `VISIBLE` (spec p1/06 R27). */
export function fieldVisibility(
  permissions: MePermissions,
  collection: string,
  field: string,
): 'VISIBLE' | 'READ_ONLY' | 'HIDDEN' {
  return permissions.fieldPermissions[collection]?.[field] ?? 'VISIBLE';
}

/** Every field the caller may see, in definition order, audit fields last. */
export function visibleFields(schema: CollectionSchema, permissions: MePermissions): CollectionSchemaField[] {
  const shown = schema.fields.filter((field) => fieldVisibility(permissions, schema.name, field.name) !== 'HIDDEN');
  return [...shown.filter((field) => !isAuditField(field)), ...shown.filter(isAuditField)];
}

/**
 * Whether the caller may change the field: not system-maintained, not on a read-only collection,
 * not `READ_ONLY` for the caller, and on an existing record not immutable.
 */
export function isEditable(
  field: CollectionSchemaField,
  schema: CollectionSchema,
  permissions: MePermissions,
  mode: 'create' | 'update',
): boolean {
  return (
    !field.systemMaintained &&
    !schema.readOnly &&
    !(mode === 'update' && field.immutable) &&
    fieldVisibility(permissions, schema.name, field.name) === 'VISIBLE'
  );
}

/** Columns of a list: `params.columns`, else the display field and up to seven others, without audit fields. */
export function listColumns(
  schema: CollectionSchema,
  permissions: MePermissions,
  columns: readonly string[] | undefined,
): CollectionSchemaField[] {
  const visible = visibleFields(schema, permissions);
  if (columns !== undefined) {
    return columns.flatMap((name) => visible.filter((field) => field.name === name));
  }
  const display = visible.find((field) => field.name === schema.displayField);
  const others = visible.filter((field) => field !== display && !isAuditField(field));
  return [...(display === undefined ? [] : [display]), ...others].slice(0, 8);
}

/** The renderer keys of Phase 1 (spec p1/11 → Field controls and values). */
export const RENDERERS = [
  'text',
  'textarea',
  'integer',
  'number',
  'checkbox',
  'date',
  'datetime',
  'json',
  'reference',
] as const;
export type Renderer = (typeof RENDERERS)[number];

export function isRenderer(value: string | null | undefined): value is Renderer {
  return (RENDERERS as readonly (string | null | undefined)[]).includes(value);
}

/** What a control holds: text for most renderers, a boolean for `checkbox`, an id or null for `reference`. */
export type ControlValue = string | boolean | null;

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** An RFC 3339 instant as a `datetime-local` value in the browser's time zone. */
function toLocalDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** A field's JSON value as its control's value. */
export function toControlValue(renderer: Renderer, value: unknown): ControlValue {
  switch (renderer) {
    case 'checkbox':
      return value === true;
    case 'reference':
      return typeof value === 'string' && value !== '' ? value : null;
    case 'datetime':
      return typeof value === 'string' ? toLocalDateTime(value) : '';
    case 'json':
      return value === null || value === undefined ? '' : JSON.stringify(value, null, 2);
    default:
      return value === null || value === undefined ? '' : String(value);
  }
}

export type Converted = { readonly ok: true; readonly value: unknown } | { readonly ok: false; readonly error: string };

/**
 * A control's value as the field's JSON value, with the client checks of the field definition
 * (required, length, pattern, range). The server stays the judge (spec p1/11 → Record form).
 */
export function fromControlValue(
  field: CollectionSchemaField,
  renderer: Renderer,
  control: ControlValue,
  t: Translate,
): Converted {
  const label = fieldLabel(field);
  const fail = (key: string, vars: Readonly<Record<string, string | number>> = {}): Converted => ({
    ok: false,
    error: t(key, { field: label, ...vars }),
  });
  if (renderer === 'checkbox') {
    return { ok: true, value: control === true };
  }
  if (control === null || control === false || (typeof control === 'string' && control.trim() === '')) {
    return field.required ? fail('blocks.check.required') : { ok: true, value: null };
  }
  const text = String(control);
  switch (renderer) {
    case 'integer':
    case 'number': {
      const number = Number(text.trim());
      if (!Number.isFinite(number)) {
        return fail('blocks.check.number');
      }
      if (renderer === 'integer' && !Number.isInteger(number)) {
        return fail('blocks.check.integer');
      }
      if (field.minimum !== undefined && number < field.minimum) {
        return fail('blocks.check.minimum', { value: field.minimum });
      }
      if (field.maximum !== undefined && number > field.maximum) {
        return fail('blocks.check.maximum', { value: field.maximum });
      }
      return { ok: true, value: number };
    }
    case 'datetime': {
      const date = new Date(text);
      return Number.isNaN(date.getTime()) ? fail('blocks.check.datetime') : { ok: true, value: date.toISOString() };
    }
    case 'json':
      try {
        return { ok: true, value: JSON.parse(text) as unknown };
      } catch {
        return fail('blocks.check.json');
      }
    case 'reference':
    case 'date':
      return { ok: true, value: text };
    default: {
      const length = [...text].length;
      if (field.minLength !== undefined && length < field.minLength) {
        return fail('blocks.check.minLength', { count: field.minLength });
      }
      if (field.maxLength !== undefined && length > field.maxLength) {
        return fail('blocks.check.maxLength', { count: field.maxLength });
      }
      if (field.pattern !== undefined && !matchesPattern(field.pattern, text)) {
        return fail('blocks.check.pattern');
      }
      return { ok: true, value: text };
    }
  }
}

/** The server's pattern syntax is fancy-regex; one JavaScript cannot compile is left to the server. */
function matchesPattern(pattern: string, text: string): boolean {
  try {
    return new RegExp(`^(?:${pattern})$`, 'u').test(text);
  } catch {
    return true;
  }
}
