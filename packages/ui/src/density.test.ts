import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyDensity, DEFAULT_DENSITY, DENSITIES, isDensity } from './density.ts';

const css = readFileSync(join(import.meta.dirname, 'styles', 'tokens.css'), 'utf8');
const SIZE_TOKENS = [
  '--kn-control-height',
  '--kn-control-height-sm',
  '--kn-control-height-icon',
  '--kn-table-row-height',
  '--kn-table-cell-block',
];

function block(selector: string): Map<string, string> {
  const start = css.indexOf(selector);
  expect(start, selector).toBeGreaterThanOrEqual(0);
  const body = css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start));
  return new Map([...body.matchAll(/(--kn-[a-z-]+):\s*([^;]+);/g)].map((m) => [m[1] ?? '', (m[2] ?? '').trim()]));
}

function rem(value: string | undefined): number {
  expect(value).toMatch(/^\d+(\.\d+)?rem$/);
  return Number.parseFloat(value ?? '');
}

describe('density', () => {
  it('has three values and defaults to compact', () => {
    expect(DENSITIES).toEqual(['compact', 'normal', 'comfortable']);
    expect(DEFAULT_DENSITY).toBe('compact');
    expect(isDensity('normal')).toBe(true);
    expect(isDensity('spacious')).toBe(false);
    expect(isDensity(undefined)).toBe(false);
  });

  it('applies the density as data-density, and null removes it', () => {
    const root = document.createElement('html');
    applyDensity('comfortable', root);
    expect(root.dataset.density).toBe('comfortable');
    applyDensity('compact', root);
    expect(root.dataset.density).toBe('compact');
    applyDensity(null, root);
    expect(root.dataset.density).toBeUndefined();
  });

  it("compact, or no attribute, keeps today's control and table sizes", () => {
    const base = block(':root,');
    expect(SIZE_TOKENS.map((token) => base.get(token))).toEqual(['2rem', '1.75rem', '1.75rem', '2rem', '0.25rem']);
    expect(css).not.toContain('data-density="compact"');
  });

  it('normal and comfortable set every size token, each step at least the one before', () => {
    const steps = [
      block(':root,'),
      block(':root[data-density="normal"] {'),
      block(':root[data-density="comfortable"] {'),
    ];
    for (const token of SIZE_TOKENS) {
      const sizes = steps.map((step) => rem(step.get(token)));
      expect(
        [...sizes].sort((a, b) => a - b),
        token,
      ).toEqual(sizes);
      expect(sizes[2], token).toBeGreaterThan(sizes[0] ?? 0);
    }
  });

  it('touch sizes apply to compact and normal, and comfortable is already at or above them', () => {
    const coarse = css.slice(css.indexOf('@media (pointer: coarse)'));
    expect(coarse).toMatch(/:root,\s*:root\[data-density="normal"\]\s*\{/);
    const touch = block('@media (pointer: coarse)');
    const comfortable = block(':root[data-density="comfortable"] {');
    for (const token of SIZE_TOKENS) {
      expect(rem(comfortable.get(token)), token).toBeGreaterThanOrEqual(rem(touch.get(token)));
    }
  });
});
