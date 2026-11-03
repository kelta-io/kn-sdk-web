import { expect, it } from 'vitest';
import { decimalWireValue } from './decimal.ts';

it('preserves precision and underflow without changing ordinary decimal number writes', () => {
  for (const text of ['1234567890123456.12', '1.2345678901234567', '1e-400', '0.10000000000000001']) {
    expect(decimalWireValue(text, Number(text))).toBe(text);
  }
  for (const text of ['12.5', '0012.500', '1.25e1', '0.00001', '-0']) {
    expect(decimalWireValue(text, Number(text))).toBe(Number(text));
  }
});
