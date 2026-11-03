import { expect, it, vi } from 'vitest';
import { decimalWireValue } from './decimal.ts';

it('preserves precision and underflow without changing ordinary decimal number writes', () => {
  for (const text of ['1234567890123456.12', '1.2345678901234567', '1e-400', '0.10000000000000001']) {
    expect(decimalWireValue(text, Number(text))).toBe(text);
  }
  for (const text of ['12.5', '0012.500', '1.25e1', '0.00001', '-0']) {
    expect(decimalWireValue(text, Number(text))).toBe(Number(text));
  }
});

it('keeps exact amounts and currency units on an engine without exact Intl string support', async () => {
  const Original = Intl.NumberFormat;
  vi.resetModules();
  const mock = vi.spyOn(Intl, 'NumberFormat').mockImplementation(function legacyNumberFormat(locale, options) {
    const formatter = new Original(locale, options);
    const format = formatter.format;
    Object.defineProperty(formatter, 'format', { value: (value: number | string) => format(Number(value)) });
    return formatter;
  });
  try {
    const { formatDecimal } = await import('./decimal.ts');
    expect(
      formatDecimal(new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }), '1234567890123456.12'),
    ).toBe('1234567890123456.12 USD');
    expect(formatDecimal(new Intl.NumberFormat('en-US'), '1234567890123456.12')).toBe('1234567890123456.12');
  } finally {
    mock.mockRestore();
    vi.resetModules();
  }
});
