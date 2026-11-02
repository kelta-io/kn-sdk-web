import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyTokens, COLOR_TOKENS, CONTRAST_PAIRS, contrastRatio, DARK, LIGHT, tokenVar } from './tokens.ts';

const css = readFileSync(join(import.meta.dirname, 'styles', 'tokens.css'), 'utf8');

function block(selector: string): Map<string, string> {
  const start = css.indexOf(selector);
  const body = css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start));
  return new Map([...body.matchAll(/(--kn-color-[a-z-]+):\s*([^;]+);/g)].map((m) => [m[1] ?? '', (m[2] ?? '').trim()]));
}

describe('tokens', () => {
  it('status text meets AA on the tinted badge backgrounds in both themes', () => {
    for (const map of [LIGHT, DARK]) {
      for (const token of ['primary', 'success', 'warning', 'danger'] as const) {
        for (const surface of [map.bg, map.surface]) {
          const tint = `#${[1, 3, 5]
            .map((offset) =>
              Math.round(
                Number.parseInt(map[token].slice(offset, offset + 2), 16) * 0.1 +
                  Number.parseInt(surface.slice(offset, offset + 2), 16) * 0.9,
              )
                .toString(16)
                .padStart(2, '0'),
            )
            .join('')}`;
          expect(contrastRatio(map[token], tint), `${token} badge on ${surface}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  it('every token pair meets AA contrast', () => {
    for (const [theme, map] of [
      ['light', LIGHT],
      ['dark', DARK],
    ] as const) {
      for (const pair of CONTRAST_PAIRS) {
        const ratio = contrastRatio(map[pair.fg], map[pair.bg]);
        expect(ratio, `${theme}: ${pair.fg} on ${pair.bg} = ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(pair.min);
      }
    }
  });

  it('tokens.css carries the values of tokens.ts in every theme block', () => {
    const light = block(':root,');
    const dark = block('[data-theme="dark"]');
    const system = block(':root:not([data-theme="light"])');
    for (const token of COLOR_TOKENS) {
      expect(light.get(tokenVar(token)), token).toBe(LIGHT[token]);
      expect(dark.get(tokenVar(token)), token).toBe(DARK[token]);
      expect(system.get(tokenVar(token)), token).toBe(DARK[token]);
    }
  });

  it('a token map is applied through CSSOM and inserts no style element', () => {
    const before = document.querySelectorAll('style').length;
    applyTokens({ primary: '#123456' });
    expect(document.documentElement.style.getPropertyValue('--kn-color-primary')).toBe('#123456');
    expect(document.querySelectorAll('style').length).toBe(before);
    document.documentElement.style.removeProperty('--kn-color-primary');
  });
});
