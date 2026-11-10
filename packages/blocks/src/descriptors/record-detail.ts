import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.record-detail`: One record's fields with inline edit, Edit and Delete, and the record actions a route offers. Its own h1 is the record's display value. */
export const recordDetailDescriptor: ComponentDescriptor = {
  key: 'kn.record-detail',
  displayName: 'Record detail',
  description:
    "One record's fields with inline edit, Edit and Delete, and the record actions a route offers. Its own h1 is the record's display value.",
  category: 'data',
  icon: 'file',
  version: '1.4.0',
  placements: ['route', 'view'],
  codeExport: {
    module: '@kn/blocks',
    name: 'RecordDetail',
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
      id: {
        type: 'string',
        title: 'Record id',
        'x-kn-bindable': true,
        'x-kn-order': 1,
      },
      routes: {
        type: 'object',
        title: 'Routes',
        description:
          'The names of the sibling list, detail, new and edit routes; the shell fills their `collection` and `id` parameters.',
        properties: {
          detail: {
            type: 'string',
            'x-kn-ref': {
              type: 'ui-routes',
              by: 'key',
              scope: 'tenant',
              onDelete: 'restrict',
            },
          },
          edit: {
            type: 'string',
            'x-kn-ref': {
              type: 'ui-routes',
              by: 'key',
              scope: 'tenant',
              onDelete: 'restrict',
            },
          },
          list: {
            type: 'string',
            'x-kn-ref': {
              type: 'ui-routes',
              by: 'key',
              scope: 'tenant',
              onDelete: 'restrict',
            },
          },
          'new': {
            type: 'string',
            'x-kn-ref': {
              type: 'ui-routes',
              by: 'key',
              scope: 'tenant',
              onDelete: 'restrict',
            },
          },
        },
        required: ['list'],
        additionalProperties: false,
        'x-kn-order': 2,
      },
      actions: {
        type: 'array',
        title: 'Record actions',
        description: 'Record action keys shown under More actions.',
        items: {
          type: 'string',
          'x-kn-ref': {
            type: 'components',
            by: 'key',
            scope: 'tenant',
            onDelete: 'restrict',
          },
        },
        uniqueItems: true,
        'x-kn-order': 3,
      },
      slots: {
        type: 'boolean',
        title: 'Slot assignments',
        description: "A route asks for its area's slot assignments (the shell reads it); default false.",
        'x-kn-order': 4,
      },
    },
    additionalProperties: false,
    required: ['collection', 'id'],
  },
  events: [],
  slots: [
    {
      name: 'body',
      description: "Replaces the field list and related lists. Its blocks read this block's record.",
      multiple: true,
    },
    {
      name: 'header',
      description: 'Replaces the title; Edit and More actions stay beside it.',
      multiple: true,
    },
    {
      name: 'rail',
      description: 'A column beside the body, shown only when something in it shows.',
      multiple: true,
    },
    {
      name: 'tabs',
      description: 'Each record section in it is a tab after the body.',
      multiple: true,
    },
  ],
  testIds: {
    root: 'record-detail',
    parts: [
      {
        id: 'activity-entry',
        description: 'One entry of the activity timeline.',
      },
      {
        id: 'confirm-dialog-confirm',
        description: "The delete confirmation's confirm button.",
      },
      {
        id: 'delete-button',
        description: 'The Delete item of the More actions menu; left out while an approval locks deletes.',
      },
      {
        id: 'edit-button',
        description: 'Opens the edit route; hidden when the caller may not edit or an approval locks updates.',
      },
      {
        id: 'error-message',
        description: 'The load error, with Retry.',
      },
      {
        id: 'field-values',
        description: 'The list of fields.',
      },
      {
        id: 'inline-field-{field}',
        description: "A field's value with its inline edit button, or its control while editing.",
      },
      {
        id: 'record-activity',
        description: "The record's activity timeline, in the rail.",
      },
      {
        id: 'record-approval-badge',
        description: 'Pending approval, with a lock icon while the approval locks updates.',
      },
      {
        id: 'record-rail',
        description: 'The column of rail items.',
      },
      {
        id: 'record-tabs',
        description: 'The tabs, when the page has any besides the body.',
      },
      {
        id: 'record-version-changed',
        description: 'The Changed badge of a field in an open version.',
      },
      {
        id: 'record-version-detail',
        description: 'The open version in the History tab, read-only.',
      },
      {
        id: 'record-version-row',
        description: 'One version in the History tab.',
      },
    ],
  },
  a11y: {
    pattern: 'none',
    keyboard: [
      {
        keys: 'Tab',
        action: "Moves to Edit, the More actions menu button and each editable field's button.",
      },
      {
        keys: 'Enter',
        action: 'On a field, opens its control; in the control, saves (Ctrl+Enter in a multi-line control).',
      },
      {
        keys: 'Escape',
        action: 'Cancels an inline edit or closes the menu.',
      },
    ],
    notes:
      'The display value is the h1; fields are a description list; More actions is a WAI-ARIA menu button; Delete confirms in an alertdialog.',
  },
};
