/** Exact numeric results with more than fifteen significant digits are strings. */
export type FormulaValue =
  | null
  | boolean
  | number
  | string
  | readonly FormulaValue[]
  | { readonly [key: string]: FormulaValue };
/** Own data properties of one immutable record snapshot. */
export type FormulaValues = Readonly<Record<string, FormulaValue | undefined>>;
/** Logical context type; numeric strings are numeric only when declared NUMBER. */
export type FormulaValueType = 'TEXT' | 'NUMBER' | 'BOOLEAN' | 'DATE' | 'DATETIME' | 'JSON' | 'NULL' | 'UNKNOWN';
export type FormulaFieldSchema = Readonly<
  Record<string, { readonly type: Exclude<FormulaValueType, 'NULL' | 'UNKNOWN'>; readonly nullable?: boolean }>
>;
export interface FormulaEnvironment {
  readonly now: string;
  readonly tz: string;
}
export interface FormulaLimits {
  readonly maxExpressionBytes: number;
  readonly maxNesting: number;
  readonly maxEvaluationSteps: number;
  readonly maxOutputBytes: number;
}
export type FormulaDiagnosticCode =
  | 'SYNTAX'
  | 'UNKNOWN_FIELD'
  | 'UNKNOWN_FUNCTION'
  | 'ARITY'
  | 'TYPE'
  | 'RETURN_TYPE'
  | 'CYCLE'
  | 'LIMIT'
  | 'DIVISION_BY_ZERO'
  | 'OVERFLOW'
  | 'INVALID_REGEX'
  | 'INVALID_DATE'
  | 'DEPENDENCY_ERROR';
export interface FormulaDiagnostic {
  readonly code: FormulaDiagnosticCode;
  readonly message: string;
  readonly position?: number;
}
export interface FormulaCheck {
  readonly valid: boolean;
  readonly inferredType: FormulaValueType | null;
  readonly nullable: boolean;
  readonly fieldRefs: readonly string[];
  readonly diagnostics: readonly FormulaDiagnostic[];
}
export interface FormulaMetadata {
  readonly engineVersion: string;
  readonly tzdbVersion: string;
}
export interface FormulaResult {
  readonly value: FormulaValue;
  readonly error?: FormulaDiagnostic;
}
export interface FormulaInitialization {
  readonly limits?: Partial<FormulaLimits>;
}
const compiledBrand: unique symbol = Symbol('kn.formula.compiled');
export interface CompiledFormula {
  readonly [compiledBrand]: true;
  readonly inferredType: FormulaValueType;
  readonly nullable: boolean;
  readonly fieldRefs: readonly string[];
  dispose(): void;
}
export interface FormulaEngine {
  readonly metadata: FormulaMetadata;
  readonly limits: FormulaLimits;
  compile(expression: string, fieldSchema?: FormulaFieldSchema): CompiledFormula;
  check(expression: string, fieldSchema?: FormulaFieldSchema): FormulaCheck;
  extractFieldRefs(expression: string): readonly string[];
  evaluate(compiled: CompiledFormula, values: FormulaValues, environment: FormulaEnvironment): FormulaValue;
  evaluateBoolean(compiled: CompiledFormula, values: FormulaValues, environment: FormulaEnvironment): boolean;
  evaluateMany(
    compiled: CompiledFormula,
    values: readonly FormulaValues[],
    environment: FormulaEnvironment,
  ): readonly FormulaResult[];
  dispose(): void;
}
/** Internal transport-independent handle construction. No numeric handle is exposed. */
export function opaqueCompiled(properties: Omit<CompiledFormula, typeof compiledBrand>): CompiledFormula {
  return Object.freeze({ ...properties, [compiledBrand]: true as const });
}
/** Bounded callable diagnostics over fixed embedded fixtures; accepts no user data/handles. */
export interface FormulaConformance {
  readonly passed: boolean;
  readonly failureCount: number;
  readonly diagnostics: readonly string[];
  readonly files: readonly { readonly file: string; readonly total: number; readonly passed: number }[];
}
