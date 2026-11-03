import type { FormulaDiagnostic, FormulaDiagnosticCode, FormulaEngine, FormulaInitialization, FormulaLimits } from './types.ts';
/** Structured formula failure. Runtime diagnostics contain no record values. */
export declare class FormulaError extends Error implements FormulaDiagnostic {
    readonly code: FormulaDiagnosticCode;
    readonly position?: number;
    constructor(diagnostic: FormulaDiagnostic);
    toJSON(): FormulaDiagnostic;
}
export interface Transport {
    compile(expression: string, schema: string, limits: string): string;
    check(expression: string, schema: string, limits: string): string;
    extractFieldRefs(expression: string, limits: string): string;
    evaluateObject(handle: number, values: unknown, environment: string, limits: string): string;
    evaluateBooleanObject(handle: number, values: unknown, environment: string, limits: string): string;
    metadata(): string;
    selfTest(): string;
    dispose(handle: number): boolean;
    free(): void;
}
export declare function failure(message: string, code?: FormulaDiagnosticCode): FormulaError;
export declare function effectiveLimits(options?: FormulaInitialization): FormulaLimits;
export declare function createEngine(transport: Transport, limits: FormulaLimits): FormulaEngine;
