import type { ComponentDescriptor, ComponentDescriptorProp } from '@kn/sdk';

const COLOR: ComponentDescriptorProp = { type: 'string', pattern: '^#[0-9a-f]{6}$' };

/**
 * `ui-theme-tokens.v1`'s color map (spec p2/23): every color token, lower-case `#rrggbb`. The
 * props dialect names properties in camel case, so the token names (`muted-fg`) are not listed;
 * kn-protocol's schema holds the complete list.
 */
const COLOR_MAP: ComponentDescriptorProp = { type: 'object', additionalProperties: COLOR };

const TOKENS: ComponentDescriptorProp = {
  type: 'object',
  properties: { light: COLOR_MAP, dark: COLOR_MAP },
  required: ['light', 'dark'],
  additionalProperties: false,
};

const LOGO_URL: ComponentDescriptorProp = { type: 'string', maxLength: 2048, pattern: '^https://[^\\s]+$' };

/** `kn.theme-tokens`: A theme's colors per mode, with contrast checks, a preview and the logo's origin check. */
export const themeTokensDescriptor: ComponentDescriptor = {
  key: 'kn.theme-tokens',
  displayName: 'Theme tokens',
  description:
    "A theme's colors per mode, with a contrast readout per pair, a preview of common surfaces and a warning for a logo the CSP blocks. Controlled: it calls no API.",
  category: 'data',
  icon: 'pencil',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/blocks',
    name: 'ThemeTokens',
  },
  propsSchema: {
    type: 'object',
    properties: {
      value: {
        ...TOKENS,
        type: ['object', 'null'],
        title: 'Colors',
        description: "Both modes' complete maps (ui-theme-tokens.v1). Absent or null: the built-in maps.",
        'x-kn-bindable': true,
        'x-kn-order': 0,
      },
      logo: {
        type: ['object', 'null'],
        title: 'Logo',
        description: "The theme's logo (ui-theme-logo.v1), checked against the image origins.",
        properties: { light: LOGO_URL, dark: LOGO_URL },
        required: ['light'],
        additionalProperties: false,
        'x-kn-bindable': true,
        'x-kn-order': 1,
      },
      imageOrigins: {
        type: 'array',
        title: 'Image origins',
        description: 'The origins the CSP lets images load from: the setting edge.image-origins.',
        items: { type: 'string' },
        uniqueItems: true,
        default: [],
        'x-kn-bindable': true,
        'x-kn-order': 2,
      },
    },
    additionalProperties: false,
  },
  events: [
    {
      name: 'change',
      description: "An accepted edit: both modes' complete maps.",
      payloadSchema: TOKENS,
    },
  ],
  slots: [],
  testIds: {
    root: 'theme-tokens',
    parts: [
      {
        id: 'contrast-{pair}',
        description: 'One pair\'s ratio and result in one mode: "<foreground>-<background>-<mode>".',
      },
      {
        id: 'theme-logo-warning-{name}',
        description: "The warning for a mode's logo whose origin is not an image origin; the name is the mode.",
      },
      {
        id: 'theme-preview-{name}',
        description: "The catalog's common surfaces in one mode's colors; the name is the mode.",
      },
    ],
  },
  a11y: {
    pattern: 'form',
    keyboard: [
      {
        keys: 'Tab',
        action: 'Moves through the color inputs, light mode first, then the preview controls.',
      },
    ],
    notes:
      'Each color input is labelled "<token>, <mode>" and takes #rrggbb; a value that is not a color is announced as an error and not applied. Pass or fail is text, not color alone.',
  },
};
