import type { Transport } from './engine.ts';
import { failure } from './engine.ts';
import type { FormulaConformance } from './types.ts';

export function fixedDiagnostics(transport: Transport): FormulaConformance {
  try {
    const report = JSON.parse(transport.selfTest()) as FormulaConformance;
    if (
      typeof report.passed !== 'boolean' ||
      report.files.length !== 4 ||
      report.diagnostics.length > 32 ||
      report.diagnostics.some((message) => [...message].length > 512)
    )
      throw failure('Invalid formula diagnostic report');
    return report;
  } catch {
    throw failure('Formula diagnostic execution failed');
  } finally {
    transport.free();
  }
}
