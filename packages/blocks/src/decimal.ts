/** Canonical decimal identity without passing the coefficient through binary floating point. */
function identity(text: string): { digits: string; exponent: number; negative: boolean } | undefined {
  const match = /^([+-]?)(\d+)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(text);
  if (match === null) return undefined;
  let digits = `${match[2]}${match[3] ?? ''}`.replace(/^0+/, '');
  let exponent = Number(match[4] ?? 0) - (match[3]?.length ?? 0);
  if (!Number.isSafeInteger(exponent)) return undefined;
  if (digits === '') return { digits: '0', exponent: 0, negative: false };
  while (digits.endsWith('0')) {
    digits = digits.slice(0, -1);
    exponent += 1;
  }
  return { digits, exponent, negative: match[1] === '-' };
}

/** DECIMAL wire values above 15 significant digits or without an exact decimal round trip stay strings. */
export function decimalWireValue(text: string, number: number): string | number {
  const exact = identity(text);
  const roundTrip = identity(String(number));
  return exact !== undefined && exact.digits.length <= 15 && JSON.stringify(exact) === JSON.stringify(roundTrip)
    ? number
    : text;
}

/** Keep numeric decimal strings intact before any binary number conversion. */
export function numericValue(value: unknown): number | string {
  return typeof value === 'string' && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value)
    ? value
    : typeof value === 'number'
      ? value
      : Number(value);
}

// TS's Intl declaration predates the ECMA-402 exact decimal-string overload. Probe that capability;
// older engines fall back to the exact input rather than silently rounding it through Number.
const exactIntl = new Intl.NumberFormat('en-US', { useGrouping: false, maximumFractionDigits: 2 });
const acceptsExactDecimal =
  (exactIntl.format as (value: number | string) => string)('1234567890123456.12') === '1234567890123456.12';
export function formatDecimal(formatter: Intl.NumberFormat, value: number | string): string {
  if (typeof value === 'string' && !acceptsExactDecimal) {
    const options = formatter.resolvedOptions();
    return options.style === 'currency' && options.currency ? `${value} ${options.currency}` : value;
  }
  return (formatter.format as (value: number | string) => string)(value);
}
