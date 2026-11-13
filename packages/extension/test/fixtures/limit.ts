import type { Json } from '@kn/extension';

export const overLimit = (value: Json | undefined, limit: number): boolean =>
  typeof value === 'number' && value > limit;
