import { readFile } from 'node:fs/promises';
import { URL } from 'node:url';
import { fixedDiagnostics } from './diagnostics.ts';
import { createEngine, effectiveLimits, FormulaError, failure } from './engine.ts';
import { loadTransport } from './transport.ts';
import type { FormulaEngine, FormulaInitialization } from './types.ts';

export { FormulaError } from './engine.ts';
export type {
  CompiledFormula,
  FormulaCheck,
  FormulaConformance,
  FormulaDiagnostic,
  FormulaDiagnosticCode,
  FormulaEngine,
  FormulaEnvironment,
  FormulaFieldSchema,
  FormulaInitialization,
  FormulaLimits,
  FormulaMetadata,
  FormulaResult,
  FormulaValue,
  FormulaValues,
  FormulaValueType,
} from './types.ts';

/** Node 24 initialization reads the packaged WASM bytes without a DOM or React dependency. */
export async function initializeFormula(options?: FormulaInitialization): Promise<FormulaEngine> {
  try {
    const limits = effectiveLimits(options);
    const bytes = await readFile(new URL('../wasm/core_formula_wasm_bg.wasm', import.meta.url));
    return createEngine(await loadTransport(bytes), limits);
  } catch (error) {
    if (error instanceof FormulaError) throw error;
    throw failure('Formula engine initialization failed');
  }
}

/** Run on a fresh process/module for exact-artifact proof; existing user state is untouched. */
export async function runFormulaDiagnostics(): Promise<import('./types.ts').FormulaConformance> {
  const bytes = await readFile(new URL('../wasm/core_formula_wasm_bg.wasm', import.meta.url));
  return fixedDiagnostics(await loadTransport(bytes));
}
