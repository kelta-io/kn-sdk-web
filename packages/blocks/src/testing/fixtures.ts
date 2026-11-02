/** Sample metadata and records for the blocks' tests and stories. Generic data only (rule 0). */
import type { CollectionSchema, CollectionSchemaField, MePermissions, RecordResource } from '@kn/sdk';
import type { FakeFieldType } from './fakeServer.ts';

/** Phase 1's field types and their renderer keys (spec p1/11 → Field controls and values). */
export const FIELD_TYPES: readonly FakeFieldType[] = [
  { key: 'STRING', displayName: 'Text', renderer: 'text' },
  { key: 'TEXT', displayName: 'Long text', renderer: 'textarea' },
  { key: 'INTEGER', displayName: 'Integer', renderer: 'integer' },
  { key: 'LONG', displayName: 'Long integer', renderer: 'integer' },
  { key: 'DOUBLE', displayName: 'Decimal', renderer: 'number' },
  { key: 'BOOLEAN', displayName: 'Checkbox', renderer: 'checkbox' },
  { key: 'DATE', displayName: 'Date', renderer: 'date' },
  { key: 'DATETIME', displayName: 'Date and time', renderer: 'datetime' },
  { key: 'JSON', displayName: 'JSON', renderer: 'json' },
  { key: 'LOOKUP', displayName: 'Lookup', renderer: 'reference' },
  { key: 'MASTER_DETAIL', displayName: 'Master-detail', renderer: 'reference' },
  // Phase 2's (spec p2/05 → The entries of this slice).
  {
    key: 'CURRENCY',
    displayName: 'Currency',
    renderer: 'currency',
    companions: [{ suffix: 'currency_code', displayName: 'Currency Code' }],
  },
  { key: 'PERCENT', displayName: 'Percent', renderer: 'percent' },
  { key: 'PHONE', displayName: 'Phone', renderer: 'phone' },
  { key: 'EMAIL', displayName: 'Email', renderer: 'email' },
  { key: 'URL', displayName: 'URL', renderer: 'url' },
  { key: 'RICH_TEXT', displayName: 'Rich text', renderer: 'rich_text' },
  { key: 'EXTERNAL_ID', displayName: 'External id', renderer: 'text' },
  { key: 'ARRAY', displayName: 'Array', renderer: 'json' },
  { key: 'GEOLOCATION', displayName: 'Geolocation', renderer: 'geolocation' },
  // A tenant type: a string shown as an email, a value with a companion under another suffix.
  { key: 'CONTACT', displayName: 'Contact', renderer: 'text', formatter: 'email' },
  {
    key: 'MONEY',
    displayName: 'Money',
    renderer: 'currency',
    companions: [{ suffix: 'unit', displayName: 'Unit' }],
  },
];

export function field(
  name: string,
  type: string,
  extra: Partial<Omit<CollectionSchemaField, 'name' | 'type'>> = {},
): CollectionSchemaField {
  return {
    name,
    displayName: name.charAt(0).toUpperCase() + name.slice(1),
    type,
    required: false,
    unique: false,
    immutable: false,
    isRelationship: extra.reference !== undefined,
    description: null,
    systemMaintained: false,
    ...extra,
  };
}

/** The four audit fields a user collection's schema starts with. */
export const AUDIT: readonly CollectionSchemaField[] = [
  field('createdAt', 'DATETIME', { displayName: 'Created at', systemMaintained: true }),
  field('createdBy', 'STRING', { displayName: 'Created by', systemMaintained: true }),
  field('updatedAt', 'DATETIME', { displayName: 'Updated at', systemMaintained: true }),
  field('updatedBy', 'STRING', { displayName: 'Updated by', systemMaintained: true }),
];

export const PEOPLE: CollectionSchema = {
  name: 'people',
  displayName: 'People',
  systemCollection: false,
  readOnly: false,
  displayField: 'name',
  fields: [...AUDIT, field('name', 'STRING', { required: true }), field('email', 'STRING')],
};

export const TASKS: CollectionSchema = {
  name: 'tasks',
  displayName: 'Tasks',
  systemCollection: false,
  readOnly: false,
  displayField: 'title',
  fields: [
    ...AUDIT,
    field('title', 'STRING', { required: true, maxLength: 80, description: 'What needs doing' }),
    field('notes', 'TEXT'),
    field('estimate', 'INTEGER', { displayName: 'Estimate (hours)', minimum: 0, maximum: 1000 }),
    field('budget', 'DOUBLE'),
    field('done', 'BOOLEAN'),
    field('dueOn', 'DATE', { displayName: 'Due on' }),
    field('remindAt', 'DATETIME', { displayName: 'Remind at' }),
    field('details', 'JSON'),
    field('owner', 'LOOKUP', {
      reference: { target: 'people', targetField: 'id', relationshipType: 'LOOKUP', relationshipName: null },
    }),
  ],
};

/** A collection without a display field: a record's display value is its id. */
export const READINGS: CollectionSchema = {
  name: 'readings',
  displayName: 'Readings',
  systemCollection: false,
  readOnly: false,
  displayField: null,
  fields: [...AUDIT, field('value', 'DOUBLE'), field('takenOn', 'DATE', { displayName: 'Taken on' })],
};

/** One field of every Phase 2 renderer key (spec p2/05). */
export const VENUES: CollectionSchema = {
  name: 'venues',
  displayName: 'Venues',
  systemCollection: false,
  readOnly: false,
  displayField: 'name',
  fields: [
    ...AUDIT,
    field('name', 'STRING', { required: true }),
    field('fee', 'CURRENCY'),
    field('occupancy', 'PERCENT'),
    field('phone', 'PHONE'),
    field('email', 'EMAIL'),
    field('website', 'URL'),
    field('about', 'RICH_TEXT'),
    field('location', 'GEOLOCATION'),
  ],
};

export function id(n: number): string {
  return `0190a000-0000-7000-8000-${String(n).padStart(12, '0')}`;
}

function audit(minutes: number): Record<string, unknown> {
  const at = new Date(Date.UTC(2026, 0, 10, 8, minutes)).toISOString();
  return { createdAt: at, createdBy: id(900), updatedAt: at, updatedBy: id(900) };
}

export const PEOPLE_RECORDS: readonly RecordResource[] = [
  { type: 'people', id: id(101), attributes: { ...audit(1), name: 'Sam Rivera', email: 'sam@example.com' } },
  { type: 'people', id: id(102), attributes: { ...audit(2), name: 'Alex Kim', email: 'alex@example.com' } },
];

export const TASK_RECORDS: readonly RecordResource[] = [
  {
    type: 'tasks',
    id: id(1),
    attributes: {
      ...audit(3),
      title: 'Write the release notes',
      notes: 'Cover the new list filters.\nLink the migration guide.',
      estimate: 3,
      budget: 1250.5,
      done: false,
      dueOn: '2026-02-01',
      remindAt: '2026-01-31T09:30:00Z',
      details: { channel: 'docs', priority: 2 },
      owner: id(101),
    },
  },
  {
    type: 'tasks',
    id: id(2),
    attributes: {
      ...audit(4),
      title: 'Review the access rules',
      notes: null,
      estimate: 8,
      budget: null,
      done: true,
      dueOn: '2026-01-20',
      remindAt: null,
      details: null,
      owner: id(102),
    },
  },
  {
    type: 'tasks',
    id: id(3),
    attributes: {
      ...audit(5),
      title: 'Plan the next sprint',
      notes: null,
      estimate: null,
      budget: 300,
      done: false,
      dueOn: null,
      remindAt: null,
      details: null,
      owner: null,
    },
  },
];

export const VENUE_RECORDS: readonly RecordResource[] = [
  {
    type: 'venues',
    id: id(201),
    attributes: {
      ...audit(6),
      name: 'Harbor Hall',
      fee: 1234.5,
      fee_currency_code: 'EUR',
      occupancy: 87.5,
      phone: '+1 555 0100',
      email: 'events@example.com',
      website: 'https://example.com/harbor-hall',
      about: '<p>A <b>bright</b> hall by the water.</p><ul><li>200 seats</li><li>Step-free</li></ul>',
      location: { latitude: 52.37, longitude: 4.89 },
    },
  },
];

/** Phase 1's permissions shape with every collection allowed (`objectPermissions` is `{}`). */
export const ALL_ALLOWED: MePermissions = {
  systemPermissions: {},
  objectPermissions: {},
  fieldPermissions: {},
};
