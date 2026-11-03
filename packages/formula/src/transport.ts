import manifest from '../wasm/manifest.json' with { type: 'json' };
import type { Transport } from './engine.ts';
import { failure } from './engine.ts';

/** Load only on explicit initialization; importing @kn/formula does not fetch/compile WASM. */
export async function loadTransport(bytes?: Uint8Array): Promise<Transport> {
  const module = await import('../wasm/core_formula_wasm.js');
  await module.default(bytes === undefined ? {} : { module_or_path: bytes.slice() });
  const transport = new module.FormulaRuntime();
  const metadata = JSON.parse(transport.metadata());
  if (metadata.engineVersion !== manifest.engineVersion || metadata.tzdbVersion !== manifest.tzdbVersion) {
    transport.free();
    throw failure('Formula engine version does not match its package');
  }
  return transport;
}
