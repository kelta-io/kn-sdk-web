import { describe, expect, it, vi } from 'vitest';
import { failedClientRules } from './clientRules.ts';
import { TASKS } from './testing/fixtures.ts';

const RULE = {
  name: 'r',
  errorConditionFormula: 'true',
  errorMessage: 'No',
  errorField: null,
  evaluateOn: 'CREATE_AND_UPDATE',
  severity: 'ERROR',
} as const;

const schema = { ...TASKS, validationRules: [RULE], formulaTimeZone: 'UTC' };

describe('failedClientRules', () => {
  it('skips every rule when the engine does not load', async () => {
    const load = vi.fn().mockRejectedValue(new Error('no wasm'));
    const failed = await failedClientRules({ schema, values: {}, create: true, storageTypeOf: () => 'text', load });
    expect(failed).toEqual([]);
    expect(load).toHaveBeenCalledOnce();
  });

  it('never loads the engine without a rule that applies', async () => {
    const load = vi.fn();
    await failedClientRules({
      schema: { ...schema, validationRules: [{ ...RULE, evaluateOn: 'UPDATE' }] },
      values: {},
      create: true,
      storageTypeOf: () => 'text',
      load,
    });
    await failedClientRules({ schema: TASKS, values: {}, create: true, storageTypeOf: () => 'text', load });
    expect(load).not.toHaveBeenCalled();
  });

  it('evaluates with the browser clock, the tenant zone and typed fields, and a blank result passes', async () => {
    const dispose = vi.fn();
    const compile = vi.fn().mockReturnValue({ dispose });
    const evaluate = vi.fn().mockReturnValue(null);
    const failed = await failedClientRules({
      schema,
      values: { title: 'a' },
      create: false,
      storageTypeOf: (field) => (field.name === 'estimate' ? 'integer' : 'text'),
      load: async () => ({ compile, evaluate }) as never,
      now: () => new Date('2026-11-06T00:00:00Z'),
    });
    expect(failed).toEqual([]);
    expect(compile.mock.calls[0]?.[1].estimate).toEqual({ type: 'NUMBER', nullable: true });
    expect(evaluate.mock.calls[0]?.[2]).toEqual({ now: '2026-11-06T00:00:00.000Z', tz: 'UTC' });
    expect(dispose).toHaveBeenCalledOnce();
  });
});
