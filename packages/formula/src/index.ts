import { fixedDiagnostics } from './diagnostics.ts';
import { createEngine, effectiveLimits, FormulaError, failure } from './engine.ts';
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

/** Initialize the one native/WASM engine; environment clock/zone remain explicit per call. */
export async function initializeFormula(options?: FormulaInitialization): Promise<FormulaEngine> {
  try {
    const limits = effectiveLimits(options);
    const { loadTransport } = await import('./transport.ts');
    return createEngine(await loadTransport(), limits);
  } catch (error) {
    if (error instanceof FormulaError) throw error;
    throw failure('Formula engine initialization failed');
  }
}

/** Callable fixed-fixture diagnostics with independent state; no caller AST/function input. */
export async function runFormulaDiagnostics(): Promise<import('./types.ts').FormulaConformance> {
  const { loadTransport } = await import('./transport.ts');
  return fixedDiagnostics(await loadTransport());
}
