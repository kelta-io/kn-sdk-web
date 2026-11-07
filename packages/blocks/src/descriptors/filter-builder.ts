import type { ComponentDescriptor } from '@kn/sdk';
import { CONDITION } from './list-shared.ts';

/** `kn.filter-builder`: A list's filter conditions, all ANDed, with operators from each field's type. */
export const filterBuilderDescriptor: ComponentDescriptor = {
  key: 'kn.filter-builder',
  displayName: 'Filter builder',
  description:
    "A list's filter conditions, all ANDed: rows of field, operator and value, with the operators the field's type accepts. Controlled: it calls no record API.",
  category: 'data',
  icon: 'search',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/blocks',
    name: 'FilterBuilder',
  },
  propsSchema: {
    type: 'object',
    properties: {
      collection: {
        type: 'string',
        title: 'Collection',
        'x-kn-ref': {
          type: 'collections',
          by: 'key',
          scope: 'tenant',
          onDelete: 'restrict',
        },
        'x-kn-bindable': true,
        'x-kn-order': 0,
      },
      value: {
        type: 'array',
        title: 'Conditions',
        description: 'The complete conditions, all ANDed.',
        items: CONDITION,
        maxItems: 20,
        'x-kn-bindable': true,
        'x-kn-order': 1,
      },
    },
    additionalProperties: false,
    required: ['collection'],
  },
  events: [
    {
      name: 'change',
      description: 'The complete conditions after a change; a row still being written is left out.',
      payloadSchema: { type: 'array', items: CONDITION },
    },
  ],
  slots: [],
  testIds: {
    root: 'filter-builder',
    parts: [
      {
        id: 'filter-add',
        description: 'Adds a condition row.',
      },
      {
        id: 'filter-remove-{index}',
        description: "A row's remove button.",
      },
      {
        id: 'filter-row-{index}',
        description: 'A condition: the selects labelled Field and Operator and the input labelled Value.',
      },
    ],
  },
  a11y: {
    pattern: 'form',
    keyboard: [
      {
        keys: 'Tab',
        action: "Moves through each row's field, operator, value and remove button, then Add filter.",
      },
    ],
    notes:
      'The builder is a fieldset; each row is a group of three labelled controls. A boolean field or the "is empty" operator takes Yes or No.',
  },
};
