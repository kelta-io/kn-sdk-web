import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.record-list`: A collection's records with server-side search, filters, sort, pagination and row actions. Its own h1 is its title, else the collection's name. */
export const recordListDescriptor: ComponentDescriptor = {
  key: 'kn.record-list',
  displayName: 'Record list',
  description:
    "A collection's records with server-side search, filters, sort, pagination and row actions. Its own h1 is its title, else the collection's name.",
  category: 'data',
  icon: 'table',
  version: '1.3.0',
  placements: ['route', 'view'],
  codeExport: {
    module: '@kn/blocks',
    name: 'RecordList',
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
        'x-kn-order': 1,
      },
      columns: {
        type: 'array',
        title: 'Columns',
        description: 'Field names; default the display field, then up to seven others without the audit fields.',
        items: {
          type: 'string',
        },
        uniqueItems: true,
        'x-kn-order': 2,
      },
      filters: {
        type: 'array',
        title: 'Filters',
        items: {
          type: 'object',
          properties: {
            control: {
              enum: ['select', 'text', 'toggle'],
            },
            field: {
              type: 'string',
            },
            filterValue: {
              description: 'The value the filter sends (any JSON value).',
            },
            label: {
              type: 'string',
            },
            op: {
              type: 'string',
              description: "A query operator the field's type accepts.",
            },
            options: {
              type: 'array',
              description: "A select's options; the first is the default.",
              items: {
                type: 'object',
                properties: {
                  filterValue: {
                    description: 'The value this option sends; an option without one adds no filter.',
                  },
                  label: {
                    type: 'string',
                  },
                  value: {
                    type: 'string',
                  },
                },
                additionalProperties: false,
                required: ['label', 'value'],
              },
            },
            whenOff: {
              description: "A toggle's value when off; on adds no filter.",
            },
          },
          additionalProperties: false,
          required: ['control', 'field', 'label', 'op'],
        },
        'x-kn-order': 3,
      },
      rowActions: {
        type: 'array',
        title: 'Row actions',
        items: {
          enum: ['delete', 'edit'],
        },
        uniqueItems: true,
        'x-kn-order': 4,
      },
      rowParams: {
        type: 'object',
        title: 'Row parameters',
        description: "More link parameters: a route parameter's name to the field that fills it.",
        additionalProperties: { type: 'string' },
        'x-kn-order': 8,
      },
      defaultSort: {
        type: 'string',
        title: 'Default sort',
        description: 'One field, `-` first for descending; used until the user sorts.',
        pattern: '^-?[a-zA-Z][a-zA-Z0-9_]*$',
        'x-kn-order': 5,
      },
      fixedFilters: {
        type: 'array',
        title: 'Fixed filters',
        description: "Filters always sent and never shown; one that cannot be sent leaves the list's records unread.",
        items: {
          type: 'object',
          properties: {
            field: {
              type: 'string',
            },
            op: {
              type: 'string',
              description: "A query operator the field's type accepts.",
            },
            value: {
              description: 'A scalar, or a list of strings for a list operator.',
            },
          },
          additionalProperties: false,
          required: ['field', 'op', 'value'],
        },
        'x-kn-order': 6,
      },
      title: {
        type: 'string',
        title: 'Title',
        description: "The page's heading; default the collection's name.",
        'x-kn-order': 7,
      },
      slots: {
        type: 'boolean',
        title: 'Slot assignments',
        description: "A route asks for its area's slot assignments (the shell reads it); default false.",
        'x-kn-order': 8,
      },
    },
    additionalProperties: false,
    required: ['collection', 'routes'],
  },
  events: [],
  slots: [],
  testIds: {
    root: 'record-list',
    parts: [
      {
        id: 'confirm-dialog-confirm',
        description: "The delete confirmation's confirm button.",
      },
      {
        id: 'data-table',
        description: 'The table of records.',
      },
      {
        id: 'delete-button-{index}',
        description: "A row's delete action.",
      },
      {
        id: 'edit-button-{index}',
        description: "A row's edit action.",
      },
      {
        id: 'empty-state',
        description: 'Shown when there are no records.',
      },
      {
        id: 'error-message',
        description: 'The load error, with Retry.',
      },
      {
        id: 'filter-{field}',
        description: 'A filter control.',
      },
      {
        id: 'header-{field}',
        description: 'A column header; a button that sorts.',
      },
      {
        id: 'list-misconfigured',
        description: 'Shown instead of the list when a fixed filter cannot be sent.',
      },
      {
        id: 'new-button',
        description: 'Opens the new route; hidden when the caller may not create.',
      },
      {
        id: 'pagination',
        description: 'The pager.',
      },
      {
        id: 'row-{index}',
        description: 'A row; a click opens the detail route.',
      },
      {
        id: 'search-input',
        description: 'Searches the display field.',
      },
    ],
  },
  a11y: {
    pattern: 'table',
    keyboard: [
      {
        keys: 'Tab',
        action: "Moves through search, filters, sortable headers, rows' links and actions, and the pager.",
      },
      {
        keys: 'Enter',
        action: "On a header, sorts by its column; on a row's link, opens its record.",
      },
    ],
    notes:
      "The table is labelled by the collection's name; sorted headers carry aria-sort; the results region is aria-busy while it loads; the pager is a labelled nav.",
  },
};
