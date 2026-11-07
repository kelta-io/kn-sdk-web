import type { UiThemeTokens } from '@kn/sdk';
import { DARK, LIGHT } from '@kn/ui';
import type { Story, StoryDefault } from '@ladle/react';
import { useState } from 'react';
import { ThemeTokens } from './ThemeTokens.tsx';

/** Keyboard and ARIA notes: each component's descriptor `a11y` (Ladle's descriptor panel, spec p2/09 K6). */
export default {
  title: 'blocks/ThemeTokens',
  meta: { components: ['kn.theme-tokens'] },
} satisfies StoryDefault;

const ORIGINS = ['https://cdn.example.com'];

/** No value: the built-in maps, every pair passing. */
export const Default: Story = () => {
  const [tokens, setTokens] = useState<UiThemeTokens | null>(null);
  return (
    <div className="p-4">
      <ThemeTokens value={tokens} imageOrigins={ORIGINS} onChange={setTokens} />
    </div>
  );
};

/** Input borders and the focus ring too faint in light mode: their non-text pairs fail. */
export const LowContrast: Story = () => (
  <div className="p-4">
    <ThemeTokens
      value={{ light: { ...LIGHT, 'input-border': '#d0d4de', ring: '#c9c4f2' }, dark: DARK }}
      imageOrigins={ORIGINS}
    />
  </div>
);

/** The dark logo is on an origin the CSP does not list. */
export const LogoBlocked: Story = () => (
  <div className="p-4">
    <ThemeTokens
      logo={{ light: 'https://cdn.example.com/logo.svg', dark: 'https://images.example.org/logo-dark.svg' }}
      imageOrigins={ORIGINS}
    />
  </div>
);
