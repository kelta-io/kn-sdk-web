import { describe, expect, it } from 'vitest';
import { mapImageUrl } from './map.ts';

const point = { latitude: 1.5, longitude: -2 };

describe('mapImageUrl', () => {
  it('fills every placeholder URL-encoded, zoom 14 by default', () => {
    expect(
      mapImageUrl({ 'ui.map.image-url': 'https://maps.example.test/{lat}/{lng}/{zoom}/{width}x{height}' }, point),
    ).toBe('https://maps.example.test/1.5/-2/14/600x300');
    expect(
      mapImageUrl(
        { 'ui.map.image-url': 'https://maps.example.test/{zoom}?s={style}', 'ui.map.zoom': 3, 'ui.map.style': 'a b' },
        point,
      ),
    ).toBe('https://maps.example.test/3?s=a%20b');
  });

  it('shows none without a template, with a placeholder lacking a value, an unknown one, or not https', () => {
    expect(mapImageUrl({}, point)).toBeNull();
    expect(mapImageUrl({ 'ui.map.image-url': '' }, point)).toBeNull();
    expect(mapImageUrl({ 'ui.map.image-url': 'https://maps.example.test/{style}' }, point)).toBeNull();
    expect(mapImageUrl({ 'ui.map.image-url': 'https://maps.example.test/{key}' }, point)).toBeNull();
    expect(mapImageUrl({ 'ui.map.image-url': 'http://maps.example.test/{lat}' }, point)).toBeNull();
    expect(mapImageUrl({ 'ui.map.image-url': '{lat}' }, point)).toBeNull();
  });

  it('ignores a zoom out of range', () => {
    expect(mapImageUrl({ 'ui.map.image-url': 'https://maps.example.test/{zoom}', 'ui.map.zoom': 40 }, point)).toBe(
      'https://maps.example.test/14',
    );
  });
});
