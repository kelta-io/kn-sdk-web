import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.i18n-provider`: Gives the components under it their messages and locale. */
export const i18nProviderDescriptor: ComponentDescriptor = {
  key: 'kn.i18n-provider',
  displayName: 'Messages provider',
  description: 'Gives the components under it their messages and locale.',
  category: 'providers',
  icon: 'globe',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/ui',
    name: 'I18nProvider',
  },
  propsSchema: {
    type: 'object',
    properties: {
      messages: {
        type: 'object',
        title: 'Messages',
        description: 'Message key to text, or to plural forms by Intl.PluralRules category.',
        'x-kn-order': 0,
      },
      locale: {
        type: 'string',
        title: 'Locale',
        default: 'en',
        'x-kn-order': 1,
      },
    },
    additionalProperties: false,
    required: ['messages'],
  },
  events: [],
  slots: [
    {
      name: 'children',
      description: 'The tree that reads the messages.',
      multiple: true,
    },
  ],
  testIds: {
    root: null,
    parts: [],
  },
  a11y: {
    pattern: 'none',
    keyboard: [],
    notes: 'Renders nothing of its own.',
  },
};
