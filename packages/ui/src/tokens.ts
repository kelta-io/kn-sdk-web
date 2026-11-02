/**
 * Design tokens (spec p1/11 → Theming): every color the catalog uses, light and dark. The CSS
 * custom properties in `styles/tokens.css` carry the same values (`tokens.test.ts` checks), and
 * `applyTokens` sets a token map through CSSOM, which is how a tenant theme (Phase 2
 * `ui-themes`) will arrive: as data, never as a style element. Defaults use a neutral canvas and indigo actions and meet WCAG 2.1 AA in both themes.
 */
export const COLOR_TOKENS = [
  'bg',
  'surface',
  'muted',
  'accent',
  'fg',
  'muted-fg',
  'border',
  'input-border',
  'primary',
  'primary-hover',
  'primary-fg',
  'danger',
  'danger-fg',
  'success',
  'warning',
  'ring',
] as const;

export type ColorToken = (typeof COLOR_TOKENS)[number];
export type TokenMap = Readonly<Record<ColorToken, string>>;

export const LIGHT: TokenMap = {
  bg: '#f7f8fc',
  surface: '#ffffff',
  muted: '#f0f2f7',
  accent: '#e9ecf5',
  fg: '#1c2130',
  'muted-fg': '#596277',
  border: '#dde2ed',
  'input-border': '#7c8598',
  primary: '#5145cd',
  'primary-hover': '#4338b0',
  'primary-fg': '#ffffff',
  danger: '#b92338',
  'danger-fg': '#ffffff',
  success: '#167348',
  warning: '#8a500b',
  ring: '#6355df',
};

export const DARK: TokenMap = {
  bg: '#111318',
  surface: '#1a1d25',
  muted: '#20242e',
  accent: '#2b3040',
  fg: '#eef0f7',
  'muted-fg': '#a2abc0',
  border: '#303645',
  'input-border': '#707c94',
  primary: '#b0a4ff',
  'primary-hover': '#c8bfff',
  'primary-fg': '#19152e',
  danger: '#ff8994',
  'danger-fg': '#241216',
  success: '#70d6a2',
  warning: '#efc06c',
  ring: '#b0a4ff',
};

/** The CSS custom property of a color token. */
export function tokenVar(token: ColorToken): string {
  return `--kn-color-${token}`;
}

/** Text/background pairs the catalog draws, with the contrast each must reach. */
export const CONTRAST_PAIRS: ReadonlyArray<{ fg: ColorToken; bg: ColorToken; min: number }> = [
  { fg: 'fg', bg: 'bg', min: 4.5 },
  { fg: 'fg', bg: 'surface', min: 4.5 },
  { fg: 'fg', bg: 'muted', min: 4.5 },
  { fg: 'fg', bg: 'accent', min: 4.5 },
  { fg: 'muted-fg', bg: 'bg', min: 4.5 },
  { fg: 'muted-fg', bg: 'surface', min: 4.5 },
  { fg: 'primary', bg: 'bg', min: 4.5 },
  { fg: 'primary', bg: 'surface', min: 4.5 },
  { fg: 'primary-fg', bg: 'primary', min: 4.5 },
  { fg: 'primary-fg', bg: 'primary-hover', min: 4.5 },
  { fg: 'danger', bg: 'bg', min: 4.5 },
  { fg: 'danger-fg', bg: 'danger', min: 4.5 },
  { fg: 'success', bg: 'bg', min: 4.5 },
  { fg: 'warning', bg: 'bg', min: 4.5 },
  // Non-text contrast (WCAG 1.4.11): focus rings and input borders.
  { fg: 'ring', bg: 'bg', min: 3 },
  { fg: 'ring', bg: 'surface', min: 3 },
  { fg: 'input-border', bg: 'bg', min: 3 },
];

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (match === null) {
    throw new Error(`not a #rrggbb color: ${hex}`);
  }
  const [r, g, b] = [match[1], match[2], match[3]].map((part) => channel(Number.parseInt(part ?? '0', 16)));
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

/** WCAG 2.x contrast ratio of two `#rrggbb` colors. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}

/**
 * Applies a (partial) token map to an element through CSSOM (`style.setProperty`), the only way
 * the shell changes a theme at run time: no style element is inserted (spec C14).
 */
export function applyTokens(map: Partial<TokenMap>, element: HTMLElement = document.documentElement): void {
  for (const token of COLOR_TOKENS) {
    const value = map[token];
    if (value !== undefined) {
      element.style.setProperty(tokenVar(token), value);
    }
  }
}
