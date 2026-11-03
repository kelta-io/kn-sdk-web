import type { Transport } from './engine.ts';
/** Load only on explicit initialization; importing @kn/formula does not fetch/compile WASM. */
export declare function loadTransport(bytes?: Uint8Array): Promise<Transport>;
