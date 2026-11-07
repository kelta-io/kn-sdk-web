import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.favorite-toggle`: Adds a page to the caller's favorites, or removes it. */
export const favoriteToggleDescriptor: ComponentDescriptor = {
  key: 'kn.favorite-toggle',
  displayName: 'Favorite toggle',
  description: "Adds a page to the caller's favorites, or removes it.",
  category: 'data',
  icon: 'star',
  version: '1.0.0',
  placements: ['view'],
  codeExport: {
    module: '@kn/blocks',
    name: 'FavoriteToggle',
  },
  propsSchema: {
    type: 'object',
    properties: {
      route: {
        type: 'string',
        title: 'Route',
        description: 'The route to favorite. Absent: the page the shell is on.',
        'x-kn-ref': {
          type: 'ui-routes',
          by: 'key',
          scope: 'tenant',
          onDelete: 'restrict',
        },
        'x-kn-order': 0,
      },
      params: {
        type: 'object',
        title: 'Parameters',
        additionalProperties: { type: 'string' },
        'x-kn-bindable': true,
        'x-kn-order': 1,
      },
    },
    additionalProperties: false,
  },
  events: [
    {
      name: 'change',
      description: 'The change was saved.',
      payloadSchema: null,
    },
  ],
  slots: [],
  testIds: {
    root: 'favorite-toggle',
    parts: [],
  },
  a11y: {
    pattern: 'button',
    keyboard: [
      {
        keys: 'Enter, Space',
        action: 'Adds or removes the favorite.',
      },
    ],
    notes: 'A toggle button: aria-pressed says whether the page is a favorite.',
  },
};
