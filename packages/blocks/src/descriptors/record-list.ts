import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.record-list`: A collection's records with server-side search, filters, sort, pagination and row actions. Its own h1 is its title, else the collection's name. */
export const recordListDescriptor: ComponentDescriptor = {
  key: 'kn.record-list',
  displayName: 'Record list',
  description:
    "A collection's records with server-side search, filters, sort, pagination and row actions. Its own h1 is its title, else the collection's name.",
  category: 'data',
  icon: 'table',
  version: '1.6.1',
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
        description:
          "More link parameters: a route parameter's name to the field that fills it, an attribute or a to-one relationship (its related id). It may fill `collection` and `id`, for rows that point at another record. The field name `id` is the row's own id.",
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
              description:
                'A scalar, a list of strings for a list operator, `{"$user": "id"}`: the signed-in user\'s id (with nobody signed in, the list reads nothing), or `{"$route": "<param>"}`: the current route\'s parameter (without it, the list reads nothing).',
              'x-kn-bindable': true,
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
        description: "The page's heading; default the collection's name. A view may bind it to `$message`.",
        'x-kn-bindable': true,
        'x-kn-order': 7,
      },
      slots: {
        type: 'boolean',
        title: 'Slot assignments',
        description: "A route asks for its area's slot assignments (the shell reads it); default false.",
        'x-kn-order': 8,
      },
      views: {
        type: 'boolean',
        title: 'Saved views and modes',
        description:
          'Turns on saved views, the filter builder (in place of `filters`), multi-sort, the column chooser, grouping and the board, calendar and gallery modes, with the state in the URL; default false.',
        default: false,
        'x-kn-order': 9,
      },
      view: {
        type: 'string',
        title: 'Pinned view',
        description: 'With `views`: the `name` of the view the list opens with when the URL names none.',
        pattern: '^[a-z][a-z0-9-]*$',
        maxLength: 100,
        'x-kn-order': 10,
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
        id: 'calendar-day-{date}',
        description: "With `views`: a day of the calendar's month grid, `yyyy-mm-dd`.",
      },
      {
        id: 'calendar-grid',
        description: "With `views`: the calendar's month grid.",
      },
      {
        id: 'calendar-next',
        description: 'With `views`: the next month.',
      },
      {
        id: 'calendar-prev',
        description: 'With `views`: the previous month.',
      },
      {
        id: 'calendar-today',
        description: "With `views`: today's month.",
      },
      {
        id: 'calendar-truncated',
        description: 'With `views`: shown when the month has more records than one read returns.',
      },
      {
        id: 'column-chooser',
        description: 'With `views`: opens the column chooser.',
      },
      {
        id: 'column-down-{field}',
        description: 'With `views`: moves a shown column one place later.',
      },
      {
        id: 'column-toggle-{field}',
        description: 'With `views`: shows or hides a column.',
      },
      {
        id: 'column-up-{field}',
        description: 'With `views`: moves a shown column one place earlier.',
      },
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
        id: 'filter-add',
        description: 'With `views`: adds a filter condition.',
      },
      {
        id: 'filter-builder',
        description: 'With `views`: the filter conditions, all ANDed.',
      },
      {
        id: 'filter-remove-{index}',
        description: "With `views`: a condition's remove button.",
      },
      {
        id: 'filter-row-{index}',
        description: 'With `views`: a condition, with the controls labelled Field, Operator and Value.',
      },
      {
        id: 'filter-{field}',
        description: 'A filter control.',
      },
      {
        id: 'gallery-card-{id}',
        description: "With `views`: a record's card in the gallery.",
      },
      {
        id: 'gallery-grid',
        description: 'With `views`: the gallery of the page.',
      },
      {
        id: 'gallery-placeholder-{id}',
        description: "With `views`: a card's placeholder, the title's initial, when there is no https image.",
      },
      {
        id: 'group-by',
        description: 'With `views`: the field the table groups by.',
      },
      {
        id: 'group-header-{value}',
        description: "With `views`: a group's header, with its count and sums; a click collapses it. `—` for no value.",
      },
      {
        id: 'group-totals-unavailable',
        description: 'With `views`: shown when there are too many groups for totals.',
      },
      {
        id: 'header-{field}',
        description: 'A column header; a button that sorts, Shift adds a level.',
      },
      {
        id: 'kanban-board',
        description: 'With `views`: the board.',
      },
      {
        id: 'kanban-card-{id}',
        description: "With `views`: a record's card on the board.",
      },
      {
        id: 'kanban-error',
        description: 'With `views`: why a move was refused.',
      },
      {
        id: 'kanban-lane-{value}',
        description: 'With `views`: a lane, a value of the lane field; `—` for no value.',
      },
      {
        id: 'kanban-move-{id}',
        description: 'With `views`: a card\'s "Move to…" menu, when the caller may edit the lane field.',
      },
      {
        id: 'list-misconfigured',
        description: 'Shown instead of the list when a fixed filter cannot be sent.',
      },
      {
        id: 'mode-empty',
        description: 'With `views`: shown when a mode has no usable field; it names the type needed.',
      },
      {
        id: 'mode-field',
        description: 'With `views`: the field a mode uses, when there is more than one.',
      },
      {
        id: 'mode-switcher',
        description: 'With `views`: opens the mode menu.',
      },
      {
        id: 'mode-{name}',
        description: 'With `views`: a mode in the menu.',
      },
      {
        id: 'new-button',
        description: 'Opens the new route; hidden when the caller may not create.',
      },
      {
        id: 'page-size',
        description: 'With `views`: the rows per page, from `ui.list.page-sizes`.',
      },
      {
        id: 'pagination',
        description: 'The pager.',
      },
      {
        id: 'publish-view-button',
        description: 'With `views`: publishes the state as a shared view; only with create on `list-views`.',
      },
      {
        id: 'row-{index}',
        description: 'A row; a click opens the detail route.',
      },
      {
        id: 'save-view-button',
        description: 'With `views`: saves the state as a personal view.',
      },
      {
        id: 'search-input',
        description: 'Searches the display field.',
      },
      {
        id: 'view-actions',
        description: "With `views`: the current view's menu, when the caller may change it.",
      },
      {
        id: 'view-default',
        description: 'With `views`: makes the view the default, or stops it being one.',
      },
      {
        id: 'view-delete',
        description: 'With `views`: deletes the view.',
      },
      {
        id: 'view-dialog-submit',
        description: "With `views`: the save, publish or rename dialog's submit button.",
      },
      {
        id: 'view-option-{id}',
        description: 'With `views`: a view in the selector; `none` for the list without a view.',
      },
      {
        id: 'view-rename',
        description: 'With `views`: renames the view.',
      },
      {
        id: 'view-selector',
        description: 'With `views`: opens the views: shared ones, then "My views".',
      },
      {
        id: 'view-unavailable',
        description: 'With `views`: a view that cannot apply; with a filter, no record is read.',
      },
      {
        id: 'view-update',
        description: 'With `views`: saves the state into the view.',
      },
      {
        id: 'views-error',
        description: 'With `views`: shown when the saved views could not be read.',
      },
    ],
  },
  a11y: {
    pattern: 'table',
    keyboard: [
      {
        keys: 'Tab',
        action:
          "Moves through search, filters, sortable headers, rows' links and actions, and the pager; with `views`, also the view, mode, column and group controls.",
      },
      {
        keys: 'Enter',
        action: "On a header, sorts by its column; on a row's link, opens its record.",
      },
      {
        keys: 'Shift+Enter',
        action: 'With `views`, on a header: adds its column as a further sort level, or flips its direction.',
      },
    ],
    notes:
      "The table is labelled by the collection's name; sorted headers carry aria-sort; the results region is aria-busy while it loads; the pager is a labelled nav. With `views`: the first column stays in place on horizontal scroll; sort levels carry numbered badges and aria-sort is on the first; the view selector is a listbox; a board card's Move to… menu does what dragging does.",
  },
};
