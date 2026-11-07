/**
 * Density (spec p2/23 → Shell → Density): how much room controls and table rows take, applied as
 * `data-density` on `<html>`. `styles/tokens.css` sets the control and table tokens per value;
 * `compact` has no rule of its own: it keeps the `:root` values, the catalog's look without the
 * attribute.
 */
export const DENSITIES = ['compact', 'normal', 'comfortable'] as const;
export type Density = (typeof DENSITIES)[number];

/** The default density: the catalog's look today. */
export const DEFAULT_DENSITY: Density = 'compact';

export function isDensity(value: unknown): value is Density {
  return typeof value === 'string' && (DENSITIES as readonly string[]).includes(value);
}

/** Sets `data-density`; `null` removes it, which looks like `compact`. */
export function applyDensity(density: Density | null, root: HTMLElement = document.documentElement): void {
  if (density === null) {
    delete root.dataset.density;
  } else {
    root.dataset.density = density;
  }
}
