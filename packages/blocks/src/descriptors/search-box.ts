import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.search-box`: A search input that reports its text once typing pauses. */
export const searchBoxDescriptor: ComponentDescriptor = {
  key: 'kn.search-box',
  displayName: 'Search box',
  description: 'A search input that reports its text once typing pauses.',
  category: 'data',
  icon: 'search',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/blocks',
    name: 'SearchBox',
  },
  propsSchema: {
    type: 'object',
    properties: {
      label: {
        type: 'string',
        title: 'Label',
        'x-kn-order': 0,
      },
      placeholder: {
        type: 'string',
        title: 'Placeholder',
        'x-kn-order': 1,
      },
      initialValue: {
        type: 'string',
        title: 'Initial value',
        'x-kn-order': 2,
      },
      debounceMs: {
        type: 'integer',
        title: 'Debounce (ms)',
        minimum: 0,
        default: 300,
        'x-kn-order': 3,
      },
    },
    additionalProperties: false,
    required: ['label'],
  },
  events: [
    {
      name: 'search',
      description: 'Typing paused; the trimmed text.',
      payloadSchema: {
        type: 'string',
      },
    },
  ],
  slots: [],
  testIds: {
    root: 'search-input',
    parts: [],
  },
  a11y: {
    pattern: 'searchbox',
    keyboard: [
      {
        keys: 'Typing',
        action: 'Searches after the debounce.',
      },
      {
        keys: 'Escape',
        action: 'Clears the text.',
      },
    ],
    notes: 'A native search input named by its label.',
  },
};
