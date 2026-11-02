/** Canonical compact JSON for schema hashes, matching core_model::canonical (Node 24). */
class NumberText {
  readonly text: string;
  constructor(text: string) {
    this.text = text;
  }
}
function numberText(source: string): string {
  if (/^-?(0|[1-9][0-9]*)$/.test(source) && source !== '-0') {
    const integer = BigInt(source);
    if (integer >= -(2n ** 63n) && integer <= 2n ** 64n - 1n) return String(integer);
  }
  const value = Number(source);
  if (!Number.isFinite(value)) throw new TypeError('Schema contains a non-finite number');
  if (value === 0) return Object.is(value, -0) ? '-0.0' : '0.0';
  const magnitude = Math.abs(value);
  if (magnitude >= 1e-3 && magnitude < 1e7) {
    const plain = String(value);
    return plain.includes('.') ? plain : `${plain}.0`;
  }
  const [mantissa = '', exponent = '0'] = value.toExponential().split('e');
  return `${mantissa.includes('.') ? mantissa : `${mantissa}.0`}E${Number(exponent)}`;
}
function compare(a: string, b: string): number {
  const left = Array.from(a, (character) => character.codePointAt(0) ?? 0);
  const right = Array.from(b, (character) => character.codePointAt(0) ?? 0);
  for (let index = 0; index < Math.min(left.length, right.length); index += 1) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return left.length - right.length;
}
function stringText(value: string): string {
  const special: Readonly<Record<string, string>> = {
    '\b': '\\b',
    '\t': '\\t',
    '\n': '\\n',
    '\f': '\\f',
    '\r': '\\r',
    '"': '\\"',
    '\\': '\\\\',
  };
  return (
    '"' +
    Array.from(value, (character) => {
      const point = character.codePointAt(0) ?? 0;
      if (point >= 0xd800 && point <= 0xdfff) throw new TypeError('Invalid Unicode in schema');
      return special[character] ?? (point < 32 ? `\\u${point.toString(16).padStart(4, '0').toUpperCase()}` : character);
    }).join('') +
    '"'
  );
}

function serialize(value: unknown): string {
  if (value instanceof NumberText) return value.text;
  if (typeof value === 'string') return stringText(value);
  if (value === null || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return `[${value.map(serialize).join(',')}]`;
  if (typeof value === 'object' && value !== null) {
    return `{${Object.entries(value)
      .sort(([a], [b]) => compare(a, b))
      .map(([key, item]) => `${stringText(key)}:${serialize(item)}`)
      .join(',')}}`;
  }
  throw new TypeError('Invalid canonical JSON value');
}
/** Preserve number tokens: JSON.parse alone loses 1.0 and integers above 2^53. */
export function canonicalJson(source: string): string {
  const parse = JSON.parse as (
    source: string,
    reviver: (key: string, value: unknown, context: { source?: string }) => unknown,
  ) => unknown;
  return serialize(
    parse(source, (_key, value, context) => {
      if (typeof value !== 'number') return value;
      if (context.source === undefined) throw new Error('Schema generation requires Node 24 JSON source support');
      return new NumberText(numberText(context.source));
    }),
  );
}
