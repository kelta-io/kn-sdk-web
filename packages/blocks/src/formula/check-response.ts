import type { FormulaCheckRequestResponse, FormulaDiagnostic, FormulaEnvironmentInferredType } from '@kn/sdk';

type Check = FormulaCheckRequestResponse['data']['attributes'];
const CODES: Record<FormulaDiagnostic['code'], true> = {
  SYNTAX: true,
  UNKNOWN_FIELD: true,
  UNKNOWN_FUNCTION: true,
  ARITY: true,
  TYPE: true,
  RETURN_TYPE: true,
  CYCLE: true,
  LIMIT: true,
  DIVISION_BY_ZERO: true,
  OVERFLOW: true,
  INVALID_REGEX: true,
  INVALID_DATE: true,
  DEPENDENCY_ERROR: true,
};
const INFERRED: Record<FormulaEnvironmentInferredType, true> = {
  TEXT: true,
  NUMBER: true,
  BOOLEAN: true,
  DATE: true,
  DATETIME: true,
  JSON: true,
  NULL: true,
  UNKNOWN: true,
};

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function diagnostic(value: unknown): value is FormulaDiagnostic {
  return (
    object(value) &&
    typeof value.code === 'string' &&
    Object.hasOwn(CODES, value.code) &&
    typeof value.message === 'string' &&
    (value.position === undefined || (Number.isSafeInteger(value.position) && Number(value.position) >= 0))
  );
}
function scalar(value: unknown): boolean {
  return (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
  );
}
/** Guard all response members consumed by this editor; wire types remain protocol-generated. */
export function isCheck(value: unknown): value is Check {
  if (
    !object(value) ||
    typeof value.valid !== 'boolean' ||
    typeof value.nullable !== 'boolean' ||
    !(
      value.inferredType === null ||
      (typeof value.inferredType === 'string' && Object.hasOwn(INFERRED, value.inferredType))
    ) ||
    !Array.isArray(value.fieldRefs) ||
    !value.fieldRefs.every((name) => typeof name === 'string') ||
    !Array.isArray(value.diagnostics) ||
    !value.diagnostics.every(diagnostic) ||
    !object(value.environment) ||
    typeof value.environment.now !== 'string' ||
    typeof value.environment.tz !== 'string' ||
    typeof value.engineVersion !== 'string' ||
    typeof value.tzdbVersion !== 'string' ||
    !object(value.limits)
  )
    return false;
  for (const key of ['maxExpressionBytes', 'maxNesting', 'maxEvaluationSteps', 'maxOutputBytes']) {
    if (!Number.isSafeInteger(value.limits[key]) || Number(value.limits[key]) < 1) return false;
  }
  if (
    value.preview !== undefined &&
    (!object(value.preview) ||
      !scalar(value.preview.value) ||
      (value.preview.error !== undefined && (!diagnostic(value.preview.error) || value.preview.value !== null)))
  )
    return false;
  return !value.valid || value.diagnostics.length === 0;
}
