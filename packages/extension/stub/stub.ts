// The conformance stub as a bundle (kn-dev spec p4/11 → The conformance stub): a hook and a
// validator that act on the written record's `name`, so a test picks a behavior by writing a
// record. It behaves like kn-sdk-rust's `kn-extension-stub.wasm`, with two differences that are
// JavaScript's: `clock` has milliseconds (a `Date` has no more), and there is `net`, which calls
// `fetch` and rejects with the thrown error's name (`ReferenceError`: the engine has no `fetch`).
//
// `stub.js` is this file bundled: `node scripts/extension-stub.ts --write`.
import { defineExtension, type Problem, type Reject, type Write } from '@kn/extension';

const name = (write: Write): unknown => (write.after ?? write.before)?.name;
const reject = (message: string): Reject => ({ reject: [{ message }] });
const conflict: Problem = { code: 'STUB_CONFLICT', message: 'The stub has a conflict' };
// A read error's name as the WIT case: `notDeclared` → `not-declared`.
const kebab = (camel: string): string => camel.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
const deep = (n: number): number => deep(n + 1) + 1;

export const { beforeSave, beforeDelete, validate } = defineExtension({
  beforeSave(write) {
    switch (name(write)) {
      case 'change':
        return { change: { note: 'set by the stub' } };
      case 'reject':
        return { reject: [{ field: 'name', code: 'STUB_REJECTED', message: 'The stub rejects this record' }] };
      case 'conflict':
        return { conflict };
      case 'loop':
        for (;;) {}
      case 'bomb': {
        const held: number[][] = [];
        for (;;) held.push(new Array<number>(65536).fill(1));
      }
      case 'deep':
        return reject(String(deep(0)));
      case 'trap':
        throw new Error('stub panic');
      case 'bad-verdict':
        return { reject: [{ field: 'no_such_field', message: 'At a field the collection lacks' }] };
      case 'read': {
        // As the wasm stub: a record with no `code` reads the collection `""`.
        const code = write.after?.code;
        try {
          return reject(`found ${kn.records.find(typeof code === 'string' ? code : '', '', 10).length}`);
        } catch (error) {
          return reject(kebab((error as Error).name));
        }
      }
      case 'clock':
        return { change: { note: new Date().toISOString() } };
      case 'log':
        kn.log('debug', 'stub debug');
        kn.log('info', 'stub info');
        kn.log('warn', 'stub warn');
        kn.log('error', 'stub error');
        return { allow: true };
      case 'net':
        try {
          fetch('http://127.0.0.1:9/');
          return reject('fetched');
        } catch (error) {
          return reject((error as Error).name);
        }
      default:
        return undefined;
    }
  },

  beforeDelete(write) {
    switch (name(write)) {
      case 'keep':
        return { reject: [{ code: 'STUB_KEPT', message: 'The stub keeps this record' }] };
      case 'conflict':
        return { conflict };
      case 'trap':
        throw new Error('stub panic');
      default:
        return { allow: true };
    }
  },

  validate(write) {
    return write.after?.code === 'bad' ? [{ field: 'code', code: 'STUB_BAD_CODE', message: 'The code is bad' }] : [];
  },
});
