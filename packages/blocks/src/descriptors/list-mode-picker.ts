import type { ComponentDescriptor } from '@kn/sdk';
import { MODES } from './list-shared.ts';

/** `kn.list-mode-picker`: A list's mode: table, board, calendar or gallery. */
export const listModePickerDescriptor: ComponentDescriptor = {
  key: 'kn.list-mode-picker',
  displayName: 'List mode picker',
  description: "A menu of a list's modes: the table, the board, the calendar and the gallery. Controlled.",
  category: 'data',
  icon: 'layout-grid',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/blocks',
    name: 'ListModePicker',
  },
  propsSchema: {
    type: 'object',
    properties: {
      value: {
        ...MODES,
        title: 'Mode',
        default: 'table',
        'x-kn-bindable': true,
        'x-kn-order': 0,
      },
      modes: {
        type: 'array',
        title: 'Modes',
        description: 'The modes offered, in order; default every mode.',
        items: MODES,
        uniqueItems: true,
        minItems: 1,
        'x-kn-order': 1,
      },
    },
    additionalProperties: false,
  },
  events: [
    {
      name: 'change',
      description: 'The mode picked.',
      payloadSchema: MODES,
    },
  ],
  slots: [],
  testIds: {
    root: 'mode-switcher',
    parts: [
      {
        id: 'mode-{name}',
        description: 'A mode in the menu: table, kanban, calendar or gallery.',
      },
    ],
  },
  a11y: {
    pattern: 'menu',
    keyboard: [
      {
        keys: 'Enter, Space, Down',
        action: 'Opens the menu on the modes.',
      },
      {
        keys: 'Up, Down, Enter',
        action: 'Move between the modes and pick one.',
      },
      {
        keys: 'Escape',
        action: 'Closes the menu and returns the focus to its button.',
      },
    ],
    notes: 'The WAI-ARIA menu button pattern; the modes are menuitemradio items, the current one checked.',
  },
};
