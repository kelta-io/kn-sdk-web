import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.combobox`: A text input that searches options as the user types and picks one value. */
export const comboboxDescriptor: ComponentDescriptor = {
  key: 'kn.combobox',
  displayName: 'Combobox',
  description: 'A text input that searches options as the user types and picks one value.',
  category: 'primitives',
  icon: 'search',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/ui',
    name: 'Combobox',
  },
  propsSchema: {
    type: 'object',
    properties: {
      value: {
        type: ['string', 'null'],
        title: 'Value',
        'x-kn-bindable': true,
        'x-kn-order': 0,
      },
      selectedLabel: {
        type: ['string', 'null'],
        title: 'Selected label',
        description: "The selected value's label, shown while the list is closed.",
        'x-kn-order': 1,
      },
      placeholder: {
        type: 'string',
        title: 'Placeholder',
        'x-kn-order': 2,
      },
      disabled: {
        type: 'boolean',
        title: 'Disabled',
        default: false,
        'x-kn-order': 3,
      },
      debounceMs: {
        type: 'integer',
        title: 'Debounce (ms)',
        minimum: 0,
        default: 300,
        'x-kn-order': 4,
      },
    },
    additionalProperties: false,
    required: ['value'],
  },
  events: [
    {
      name: 'blur',
      description: 'Focus left the input.',
      payloadSchema: null,
    },
    {
      name: 'change',
      description: 'The user chose an option, or emptied the text (null).',
      payloadSchema: {
        type: ['string', 'null'],
      },
    },
  ],
  slots: [],
  testIds: {
    root: null,
    parts: [],
  },
  a11y: {
    pattern: 'combobox',
    keyboard: [
      {
        keys: 'Typing',
        action: 'Searches after the debounce.',
      },
      {
        keys: 'Down',
        action: 'Opens the list.',
      },
      {
        keys: 'Up, Down',
        action: 'Move through the options.',
      },
      {
        keys: 'Enter',
        action: 'Chooses the active option.',
      },
      {
        keys: 'Escape',
        action: 'Closes the list.',
      },
    ],
    notes:
      'The WAI-ARIA combobox pattern: role=combobox, aria-expanded, aria-activedescendant, a listbox of options. Emptying the text clears the value. The options come from the code-only search prop.',
  },
};
