import { describe, expect, it } from 'vitest';
import { applyThemeMode, readThemeMode, THEME_MODE_KEY, writeThemeMode } from './theme.ts';

describe('theme mode', () => {
  it("uses today's key and defaults to system", () => {
    expect(THEME_MODE_KEY).toBe('kelta_theme_mode');
    localStorage.removeItem(THEME_MODE_KEY);
    expect(readThemeMode()).toBe('system');
    localStorage.setItem(THEME_MODE_KEY, 'purple');
    expect(readThemeMode()).toBe('system');
  });

  it('round-trips a mode and survives blocked storage', () => {
    writeThemeMode('dark');
    expect(readThemeMode()).toBe('dark');
    const blocked = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(readThemeMode(blocked)).toBe('system');
    expect(() => writeThemeMode('light', blocked)).not.toThrow();
  });

  it('applies the mode as data-theme, and system removes it', () => {
    const root = document.createElement('html');
    applyThemeMode('dark', root);
    expect(root.dataset.theme).toBe('dark');
    applyThemeMode('system', root);
    expect(root.dataset.theme).toBeUndefined();
  });
});
