// @vitest-environment node
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import type { ReadErrorName } from '../src/index.ts';
import { compileBundle, completeWrite, ReadError, type RunOptions, runBundle } from '../src/run.ts';

const STUB_FILE = fileURLToPath(new URL('../stub/stub.js', import.meta.url));
const STUB = readFileSync(STUB_FILE, 'utf8');
const CLI = fileURLToPath(new URL('../node/cli.js', import.meta.url));
const scratch = mkdtempSync(join(tmpdir(), 'kn-extension-'));

afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

/** The stub's `beforeSave` for a record of this `name`. */
const save = (name: string, options: RunOptions<'beforeSave'> = {}) =>
  runBundle(STUB, { entry: 'beforeSave', ...options, write: { after: { name }, ...options.write } });
/** The stub's `beforeDelete` for a stored record of this `name`. */
const remove = (name: string) => runBundle(STUB, { entry: 'beforeDelete', write: { before: { name } } });
/** What the stub's `beforeSave` rejects with. */
const said = async (name: string, options: RunOptions<'beforeSave'> = {}): Promise<string | undefined> => {
  const result = await save(name, options);
  return result.ok && 'reject' in result.value ? result.value.reject[0]?.message : undefined;
};

describe('kn-extension test', { timeout: 120_000 }, () => {
  it('test runs a bundle on the pinned engine', async () => {
    // Every verdict of `beforeSave`, through the conformance stub.
    for (const name of ['allow', 'anything else', 'keep']) {
      expect(await save(name), name).toEqual({ ok: true, value: { allow: true }, logs: [] });
    }
    expect(await save('change')).toEqual({ ok: true, value: { change: { note: 'set by the stub' } }, logs: [] });
    expect(await save('reject')).toEqual({
      ok: true,
      value: { reject: [{ field: 'name', code: 'STUB_REJECTED', message: 'The stub rejects this record' }] },
      logs: [],
    });
    expect(await save('conflict')).toEqual({
      ok: true,
      value: { conflict: { code: 'STUB_CONFLICT', message: 'The stub has a conflict' } },
      logs: [],
    });
    // Only the platform knows the collection's fields: here the verdict is a plain reject.
    expect(await save('bad-verdict')).toMatchObject({ ok: true, value: { reject: [{ field: 'no_such_field' }] } });

    // Every verdict of `beforeDelete`.
    expect(await remove('keep')).toEqual({
      ok: true,
      value: { reject: [{ code: 'STUB_KEPT', message: 'The stub keeps this record' }] },
      logs: [],
    });
    expect(await remove('conflict')).toMatchObject({ ok: true, value: { conflict: { code: 'STUB_CONFLICT' } } });
    for (const name of ['allow', 'reject']) {
      expect(await remove(name), name).toEqual({ ok: true, value: { allow: true }, logs: [] });
    }

    // The validator.
    expect(await runBundle(STUB, { entry: 'validate', write: { after: { code: 'bad' } } })).toEqual({
      ok: true,
      value: [{ field: 'code', code: 'STUB_BAD_CODE', message: 'The code is bad' }],
      logs: [],
    });
    expect(await runBundle(STUB, { entry: 'validate', write: { after: { code: 'good' } } })).toMatchObject({
      value: [],
    });

    // A thrown value fails the call.
    expect(await save('trap')).toEqual({
      ok: false,
      error: { kind: 'exception', message: 'Error: stub panic' },
      logs: [],
    });
    expect(await remove('trap')).toMatchObject({ ok: false, error: { kind: 'exception' } });
  });

  it('the stub reads through the stub records host', async () => {
    const records = { things: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] };
    expect(await said('read', { write: { after: { name: 'read', code: 'things' } }, records })).toBe('found 3');
    // A collection the host does not hold is one the capability's `reads` does not name.
    expect(await said('read', { write: { after: { name: 'read', code: 'others' } }, records })).toBe('not-declared');
    expect(await said('read', { write: { after: { name: 'read', code: 'things' } } })).toBe('not-declared');
    // As the wasm stub: a record with no `code` reads the collection `""`.
    expect(await said('read', { records })).toBe('not-declared');
    expect(await said('read', { records: { '': [{ id: 'a' }] } })).toBe('found 1');

    // Every read error, by its WIT case.
    const cases: [ReadErrorName, string][] = [
      ['notDeclared', 'not-declared'],
      ['forbidden', 'forbidden'],
      ['limitExceeded', 'limit-exceeded'],
      ['invalidFilter', 'invalid-filter'],
      ['unavailable', 'unavailable'],
    ];
    for (const [name, kebab] of cases) {
      const seen: unknown[][] = [];
      const recordsHost = {
        find: (...args: unknown[]) => {
          seen.push(args);
          throw new ReadError(name, 'why');
        },
      };
      expect(await said('read', { write: { after: { name: 'read', code: 'things' } }, recordsHost }), name).toBe(kebab);
      expect(seen).toEqual([['things', '', 10]]);
    }
  });

  it('the stub logs, reads the clock and finds no network', async () => {
    expect(await save('log')).toEqual({
      ok: true,
      value: { allow: true },
      logs: [
        { level: 'debug', message: 'stub debug' },
        { level: 'info', message: 'stub info' },
        { level: 'warn', message: 'stub warn' },
        { level: 'error', message: 'stub error' },
      ],
    });

    // Under jco the clock is Node's, not the write's time: no frozen clock here.
    const before = Date.now();
    const clock = await save('clock', { write: { after: { name: 'clock' }, now: '2001-02-03T04:05:06.000000Z' } });
    const note = clock.ok && 'change' in clock.value ? String(clock.value.change.note) : '';
    expect(note).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(Date.parse(note)).toBeGreaterThanOrEqual(before);

    // `net` rejects with the thrown error's name: the engine has no `fetch`.
    expect(await said('net')).toBe('ReferenceError');
  });

  it('gives the write in the JavaScript binding, with defaults for what is absent', async () => {
    const echo = 'export const beforeSave = (write) => ({ change: { write } });';
    const result = await runBundle(echo, { write: { after: { id: 'r1', b: 1, a: null }, settings: { limit: 3 } } });
    const write = completeWrite({
      after: { id: 'r1', b: 1, a: null },
      settings: { limit: 3 },
      now: expect.any(String),
    });
    expect(result).toEqual({ ok: true, value: { change: { write } }, logs: [] });
    expect(write).toMatchObject({ operation: 'create', changed: ['a', 'b'], changeSource: 'API', locale: 'en' });
    expect(write).not.toHaveProperty('recordId');
    expect(write).not.toHaveProperty('before');
    expect(completeWrite().now).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/);

    // The operation follows which of `before` and `after` is there; a delete has no `after`.
    expect(completeWrite({ before: { id: 'r1' }, after: { id: 'r1' } })).toMatchObject({ operation: 'update' });
    const deleted = completeWrite({ before: { id: 'r1' }, recordId: 'r1' });
    expect(deleted).toMatchObject({ operation: 'delete', recordId: 'r1', changed: [] });
    expect(deleted).not.toHaveProperty('after');

    // Without `entry`, a delete calls `beforeDelete`, and a guest caller has no user id.
    const which = [
      'export const beforeSave = () => ({ reject: [{ message: "save" }] });',
      'export const beforeDelete = (write) => ({ reject: [{ message: ["delete", write.caller.kind, String(write.caller.userId)].join(" ") }] });',
    ].join('\n');
    expect(await runBundle(which)).toMatchObject({ value: { reject: [{ message: 'save' }] } });
    expect(await runBundle(which, { write: { before: {}, caller: { kind: 'guest' } } })).toMatchObject({
      value: { reject: [{ message: 'delete guest undefined' }] },
    });
  });

  it('answers as the platform reads a bundle', async () => {
    // A missing export allows, or finds no problem.
    const only = 'export const validate = () => [{ message: "no" }];';
    expect(await runBundle(only, { entry: 'beforeSave' })).toMatchObject({ ok: true, value: { allow: true } });
    expect(await runBundle(only, { entry: 'beforeDelete' })).toMatchObject({ ok: true, value: { allow: true } });
    expect(await runBundle('export const beforeSave = () => {};', { entry: 'validate' })).toMatchObject({ value: [] });

    // A function may be async.
    const later = 'export async function beforeSave() { return await Promise.resolve({ change: { later: true } }); }';
    expect(await runBundle(later)).toMatchObject({ ok: true, value: { change: { later: true } } });

    // What is no verdict is an invalid result: the engine's own, and the protocol constants.
    const invalid = (body: string, entry: 'beforeSave' | 'beforeDelete' | 'validate' = 'beforeSave') =>
      runBundle(`export const ${entry} = () => (${body});`, { entry });
    for (const body of ['7', '{ reject: "no" }', '{ allow: false }', '{ allow: true, change: {} }']) {
      expect(await invalid(body), body).toMatchObject({ ok: false, error: { kind: 'invalidResult' } });
    }
    expect(await invalid('{ change: { a: 1 } }', 'beforeDelete')).toMatchObject({ error: { kind: 'invalidResult' } });
    expect(await invalid('{ message: "not an array" }', 'validate')).toMatchObject({
      error: { kind: 'invalidResult' },
    });
    expect(await invalid('{ reject: [{ code: "lower_case", message: "no" }] }')).toEqual({
      ok: false,
      error: { kind: 'invalidResult', message: "'beforeSave': a problem's 'code' matches ^[A-Z][A-Z0-9_]{0,62}$" },
      logs: [],
    });
    expect(await invalid('{ conflict: { message: "" } }')).toMatchObject({ error: { kind: 'invalidResult' } });
    expect(await invalid(`[{ message: "x".repeat(1001) }]`, 'validate')).toMatchObject({
      error: { kind: 'invalidResult', message: "'validate': a problem's 'message' has 1 to 1000 characters" },
    });
    expect(await invalid(`[{ message: "x".repeat(1000) }]`, 'validate')).toMatchObject({ ok: true });

    // What is no bundle does not compile: the platform refuses it at fetch.
    expect(await runBundle("import { a } from './a.js'; export const beforeSave = a;")).toMatchObject({
      ok: false,
      error: { kind: 'syntax' },
    });
    expect(await compileBundle('export const beforeSave = () => {}; export const other = 1;')).toMatchObject({
      ok: true,
      value: { exports: ['beforeSave'] },
    });
  });

  it('serves records from the stub host', async () => {
    const records = {
      orders: [
        { id: 'o1', status: 'open', total: 5 },
        { id: 'o2', status: 'closed', total: 5 },
        { id: 'o3', status: 'open', total: 9 },
      ],
      many: Array.from({ length: 60 }, (_, index) => ({ id: `m${index}` })),
    };
    const read = (expression: string) =>
      runBundle(
        `export function beforeSave() {
           try { return { change: { read: ${expression} ?? null } }; }
           catch (error) { return { reject: [{ message: error.name + ': ' + error.message }] }; }
         }`,
        { records },
      );
    const value = async (expression: string) => {
      const result = await read(expression);
      return result.ok && 'change' in result.value ? result.value.change.read : result;
    };
    expect(await value('kn.records.get("orders", "o2")')).toEqual({ id: 'o2', status: 'closed', total: 5 });
    // None is `undefined`.
    expect(await value('kn.records.get("orders", "o9") === undefined')).toBe(true);
    expect(await value('kn.records.find("orders").map((order) => order.id)')).toEqual(['o1', 'o2', 'o3']);
    expect(await value('kn.records.find("orders", "filter[status]=open&filter[total]=9")')).toEqual([
      records.orders[2],
    ]);
    expect(await value('kn.records.find("orders", "", 2).length')).toBe(2);
    // Without a limit the platform's applies: its default is 50.
    expect(await value('kn.records.find("many").length')).toBe(50);
    expect(await read('kn.records.get("customers", "c1")')).toMatchObject({
      value: { reject: [{ message: expect.stringMatching(/^notDeclared: /) }] },
    });
    expect(await read('kn.records.find("orders", "filter[total][gt]=5")')).toMatchObject({
      value: { reject: [{ message: expect.stringMatching(/^invalidFilter: the stub host matches only/) }] },
    });
    expect(await read('kn.records.find("orders", "sort=id")')).toMatchObject({
      value: { reject: [{ message: expect.stringMatching(/^invalidFilter: /) }] },
    });
  });

  it('runs a bundle from the command line', () => {
    const run = (...argv: string[]) => spawnSync(process.execPath, [CLI, 'test', ...argv], { encoding: 'utf8' });
    const file = (name: string, value: unknown): string => {
      const path = join(scratch, name);
      writeFileSync(path, JSON.stringify(value));
      return path;
    };

    // Without a write: a create of an empty record, `beforeSave` and `validate`.
    const plain = run(STUB_FILE);
    expect(plain.status).toBe(0);
    expect(JSON.parse(plain.stdout)).toMatchObject({
      sha256: readFileSync(`${STUB_FILE}.sha256`, 'utf8').trim(),
      exports: ['beforeSave', 'beforeDelete', 'validate'],
      write: { operation: 'create', after: {} },
      calls: { beforeSave: { ok: true, value: { allow: true } }, validate: { ok: true, value: [] } },
    });

    const read = run(
      STUB_FILE,
      '--write',
      file('read.json', { after: { name: 'read', code: 'things' } }),
      '--records',
      file('records.json', { things: [{ id: 't1' }] }),
    );
    expect(JSON.parse(read.stdout).calls.beforeSave.value).toEqual({ reject: [{ message: 'found 1' }] });

    const removed = run(STUB_FILE, '--write', file('keep.json', { before: { name: 'keep' } }));
    expect(removed.status).toBe(0);
    expect(Object.keys(JSON.parse(removed.stdout).calls)).toEqual(['beforeDelete']);

    // A call that gives no answer exits 1, with the error in the output.
    const trap = run(STUB_FILE, '--write', file('trap.json', { after: { name: 'trap' } }), '--entry', 'beforeSave');
    expect(trap.status).toBe(1);
    expect(JSON.parse(trap.stdout).calls).toEqual({
      beforeSave: { ok: false, error: { kind: 'exception', message: 'Error: stub panic' }, logs: [] },
    });

    // What is no bundle exits 1; a wrong command line exits 2.
    const noBundle = run(file('import.js', null).replace('import.js', 'missing.js'));
    expect(noBundle.status).toBe(1);
    writeFileSync(join(scratch, 'import.js'), "import './a.js'; export const beforeSave = () => {};");
    const withImport = run(join(scratch, 'import.js'));
    expect(withImport.status).toBe(1);
    expect(withImport.stderr).toContain('is not a bundle the engine compiles');
    for (const argv of [[], [STUB_FILE, '--entry', 'afterSave'], [STUB_FILE, '--unknown'], [STUB_FILE, 'extra']]) {
      expect(run(...argv).status, argv.join(' ')).toBe(2);
    }
  });
});
