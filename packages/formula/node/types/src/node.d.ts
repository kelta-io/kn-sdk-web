import type { FormulaEngine, FormulaInitialization } from './types.ts';
export { FormulaError } from './engine.ts';
export type { CompiledFormula, FormulaCheck, FormulaConformance, FormulaDiagnostic, FormulaDiagnosticCode, FormulaEngine, FormulaEnvironment, FormulaFieldSchema, FormulaInitialization, FormulaLimits, FormulaMetadata, FormulaResult, FormulaValue, FormulaValues, FormulaValueType, } from './types.ts';
/** Node 24 initialization reads the packaged WASM bytes without a DOM or React dependency. */
export declare function initializeFormula(options?: FormulaInitialization): Promise<FormulaEngine>;
/** Run on a fresh process/module for exact-artifact proof; existing user state is untouched. */
export declare function runFormulaDiagnostics(): Promise<import('./types.ts').FormulaConformance>;
