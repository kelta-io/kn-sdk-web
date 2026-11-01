/**
 * Theme mode (spec p1/11 → Theming → Mode): light, dark or system, kept in `localStorage`
 * `kelta_theme_mode` and applied as `data-theme` on `<html>`. System removes the attribute, so
 * `prefers-color-scheme` decides (tokens.css).
 */
export const THEME_MODE_KEY = 'kelta_theme_mode';
export const THEME_MODES = ['light', 'dark', 'system'] as const;
export type ThemeMode = (typeof THEME_MODES)[number];

function isThemeMode(value: unknown): value is ThemeMode {
  return typeof value === 'string' && (THEME_MODES as readonly string[]).includes(value);
}

/** The stored mode, `system` when none or unreadable (a blocked storage never throws here). */
export function readThemeMode(storage: Pick<Storage, 'getItem'> | undefined = globalThis.localStorage): ThemeMode {
  try {
    const value = storage?.getItem(THEME_MODE_KEY);
    return isThemeMode(value) ? value : 'system';
  } catch {
    return 'system';
  }
}

export function writeThemeMode(
  mode: ThemeMode,
  storage: Pick<Storage, 'setItem'> | undefined = globalThis.localStorage,
): void {
  try {
    storage?.setItem(THEME_MODE_KEY, mode);
  } catch {
    // Storage blocked: the mode lasts for this page only.
  }
}

export function applyThemeMode(mode: ThemeMode, root: HTMLElement = document.documentElement): void {
  if (mode === 'system') {
    delete root.dataset.theme;
  } else {
    root.dataset.theme = mode;
  }
}
