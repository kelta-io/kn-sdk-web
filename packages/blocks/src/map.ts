/**
 * The geolocation display's static map (spec p2/05 → Map settings, D11). The provider is data:
 * an operator sets the URL template `ui.map.image-url`, a tenant may set its style and token.
 * No provider, host or style is in code.
 */
import type { ClientSettings } from './context.tsx';

/** The map's size on a record's detail. */
export const MAP_SIZE = { width: 600, height: 300 } as const;

/** `ui.map.zoom` when absent or out of range. */
export const DEFAULT_MAP_ZOOM = 14;

const PLACEHOLDER = /\{([^{}]*)\}/g;

function setting(settings: ClientSettings, key: string): string | null {
  const value = settings[key];
  return typeof value === 'string' && value !== '' ? value : null;
}

function zoomOf(settings: ClientSettings): number {
  const value = settings['ui.map.zoom'];
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 22 ? value : DEFAULT_MAP_ZOOM;
}

/**
 * The static map image's URL for a point, or null when there is none to show: no template, a
 * placeholder without a value (`{style}` without `ui.map.style`, `{token}` without
 * `ui.map.access-token`; `{zoom}` always has one), an unknown placeholder, or a result that is
 * not an `https` URL. Every value is filled URL-encoded.
 */
export function mapImageUrl(
  settings: ClientSettings,
  point: { readonly latitude: number; readonly longitude: number },
  size: { readonly width: number; readonly height: number } = MAP_SIZE,
): string | null {
  const template = setting(settings, 'ui.map.image-url');
  if (template === null) {
    return null;
  }
  const values: Readonly<Record<string, string | null>> = {
    lat: String(point.latitude),
    lng: String(point.longitude),
    zoom: String(zoomOf(settings)),
    width: String(size.width),
    height: String(size.height),
    style: setting(settings, 'ui.map.style'),
    token: setting(settings, 'ui.map.access-token'),
  };
  let missing = false;
  const filled = template.replace(PLACEHOLDER, (_whole, name: string) => {
    const value = Object.hasOwn(values, name) ? values[name] : null;
    if (value === null || value === undefined) {
      missing = true;
      return '';
    }
    return encodeURIComponent(value);
  });
  if (missing) {
    return null;
  }
  try {
    return new URL(filled).protocol === 'https:' ? filled : null;
  } catch {
    return null;
  }
}
