import type { ComponentDescriptorProp } from '@kn/sdk';

/** One filter condition (spec p2/28 → `list-views` `filters`): `{field, op, value}`. */
export const CONDITION: ComponentDescriptorProp = {
  type: 'object',
  properties: {
    field: { type: 'string', description: 'A field name.' },
    op: { type: 'string', description: "A query operator the field's type accepts." },
    value: { description: 'A scalar, or a list of strings for a list operator.' },
  },
  required: ['field', 'op', 'value'],
  additionalProperties: false,
};

export const MODES: ComponentDescriptorProp = { enum: ['calendar', 'gallery', 'kanban', 'table'] };
