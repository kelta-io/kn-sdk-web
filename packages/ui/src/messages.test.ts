import { describe, expect, it } from 'vitest';
import { uiMessages } from './messages.ts';

const sources = import.meta.glob<string>(['./**/*.{ts,tsx}', '!./**/*.test.{ts,tsx}', '!./**/*.stories.tsx'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

describe('uiMessages', () => {
  it('has a message for every key the components use', () => {
    const used = Object.values(sources).flatMap((source) =>
      [...source.matchAll(/\bt\(\s*'([^']+)'/g)].map((match) => match[1] ?? ''),
    );
    expect(used.length).toBeGreaterThan(10);
    expect(used.filter((key) => !(key in uiMessages))).toEqual([]);
  });

  it('uses only its own prefix', () => {
    expect(Object.keys(uiMessages).filter((key) => !key.startsWith('ui.'))).toEqual([]);
  });
});
