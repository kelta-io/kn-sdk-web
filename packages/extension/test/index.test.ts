// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { defineExtension, isReadError, READ_ERROR_NAMES, type Write } from '../src/index.ts';
import { completeWrite, ReadError } from '../src/run.ts';

const write: Write = completeWrite({ after: { name: 'a' } });

describe('defineExtension', () => {
  it('gives the three exports, with a default for each one not written', async () => {
    const { beforeSave, beforeDelete, validate } = defineExtension({});
    expect(await beforeSave(write)).toBeUndefined();
    expect(await beforeDelete(write)).toBeUndefined();
    expect(await validate(write)).toEqual([]);
  });

  it('keeps what the author wrote, and its `this`', async () => {
    const extension = {
      problem: { message: 'no' },
      beforeSave() {
        return { reject: [this.problem] };
      },
      validate() {
        return [this.problem];
      },
    };
    // Destructured, as a bundle exports them.
    const { beforeSave, beforeDelete, validate } = defineExtension(extension);
    expect(await beforeSave(write)).toEqual({ reject: [{ message: 'no' }] });
    expect(await validate(write)).toEqual([{ message: 'no' }]);
    expect(await beforeDelete(write)).toBeUndefined();
  });
});

describe('isReadError', () => {
  it('knows a read error by its name', () => {
    for (const name of READ_ERROR_NAMES) {
      expect(isReadError(new ReadError(name))).toBe(true);
      expect(isReadError(Object.assign(new Error('why'), { name }))).toBe(true);
    }
    expect(isReadError(new TypeError('no'))).toBe(false);
    expect(isReadError({ name: 'forbidden' })).toBe(false);
    expect(isReadError(undefined)).toBe(false);
  });
});
