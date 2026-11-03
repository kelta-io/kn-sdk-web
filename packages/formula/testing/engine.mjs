import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { FormulaError, initializeFormula, runFormulaDiagnostics } from '../src/node.ts';

const environment = { now: '2026-11-03T00:30:00.123Z', tz: 'America/New_York' };
const engines = [];
afterEach(() => {
  for (const engine of engines.splice(0)) engine.dispose();
});
async function engine(options) {
  const value = await initializeFormula(options);
  engines.push(value);
  return value;
}

test('all365 frozen vectors pass in the exact committed WASM on a fresh module', async () => {
  const report = await runFormulaDiagnostics();
  assert.equal(report.passed, true, JSON.stringify(report));
  assert.equal(report.failureCount, 0);
  assert.deepEqual(report.diagnostics, []);
  assert.deepEqual(
    report.files.map((file) => [file.total, file.passed]),
    [
      [44, 44],
      [91, 91],
      [92, 92],
      [138, 138],
    ],
  );
});

test('exact arithmetic and explicit tenant environment', async () => {
  const formula = await engine();
  assert.deepEqual(formula.metadata, { engineVersion: '1.0.0', tzdbVersion: '2026e' });
  for (const [expression, expected] of [
    ['0.1 + 0.2', 0.3],
    ['ROUND(-2.5,0)', -3],
    ['1234567890123456', '1234567890123456'],
    ['TEXT(null)', 'null'],
    ['TODAY()', '2026-11-02'],
    ['NOW()', environment.now],
  ]) {
    const compiled = formula.compile(expression);
    assert.equal(formula.evaluate(compiled, {}, environment), expected);
    compiled.dispose();
  }
});
test('schema numeric strings, all lazy branches and ignored arguments', async () => {
  const formula = await engine();
  const schema = { Amount: { type: 'NUMBER', nullable: false }, Code: { type: 'TEXT', nullable: false } };
  const values = { Amount: '9007199254740993', Code: '12' };
  assert.equal(formula.evaluate(formula.compile('Amount + 1', schema), values, environment), '9007199254740994');
  assert.equal(formula.evaluate(formula.compile('Code + 1', schema), values, environment), '121');
  for (const [expression, code] of [
    ['IF(true,1,Missing)', 'UNKNOWN_FIELD'],
    ['IF(true,1,false)', 'TYPE'],
    ['IF(true,1,2,Missing)', 'UNKNOWN_FIELD'],
  ])
    assert.equal(formula.check(expression, schema).diagnostics[0].code, code);
  assert.deepEqual(formula.extractFieldRefs('IF(true, Amount, Code, Amount)'), ['Amount', 'Code']);
});
test('unused getter, cyclic and huge sparse source fields remain unobserved', async () => {
  const formula = await engine();
  const guarded = formula.compile('IF(true,1,LEN(TEXT(Hidden)))');
  let calls = 0;
  const getter = Object.defineProperty({}, 'Hidden', {
    enumerable: true,
    get() {
      calls++;
      throw Error('secret-record-value');
    },
  });
  const cyclic = {};
  cyclic.self = cyclic;
  for (const values of [getter, { Hidden: new Array(4294967295) }, { Hidden: cyclic }])
    assert.equal(formula.evaluate(guarded, values, environment), 1);
  assert.equal(calls, 0);
  const actual = formula.compile('TEXT(Hidden)');
  assert.throws(() => formula.evaluate(actual, getter, environment), { code: 'TYPE' });
  assert.equal(calls, 0);
  assert.throws(() => formula.evaluate(actual, { Hidden: new Array(4294967295) }, environment), { code: 'LIMIT' });
});
test('own data descriptors exclude prototypes, accessors and toJSON execution', async () => {
  const formula = await engine();
  const compiled = formula.compile('TEXT(Payload)');
  let calls = 0;
  assert.equal(
    formula.evaluate(
      compiled,
      Object.create({
        get Payload() {
          calls++;
          return 'secret-record-value';
        },
      }),
      environment,
    ),
    'null',
  );
  const payload = Object.defineProperty({ z: [1, '𝄞'], a: true }, 'hidden', {
    get() {
      calls++;
      return 'secret-record-value';
    },
    enumerable: false,
  });
  assert.equal(formula.evaluate(compiled, { Payload: payload }, environment), '{"a":true,"z":[1,"𝄞"]}');
  assert.throws(
    () =>
      formula.evaluate(
        compiled,
        {
          Payload: {
            toJSON() {
              calls++;
              return 'secret-record-value';
            },
          },
        },
        environment,
      ),
    { code: 'TYPE' },
  );
  assert.equal(calls, 0);
});
test('batch values and errors stay ordered under one captured environment', async () => {
  const formula = await engine();
  const compiled = formula.compile('10 / Amount');
  assert.deepEqual(formula.evaluateMany(compiled, [{ Amount: 2 }, { Amount: 0 }, { Amount: 5 }], environment), [
    { value: 5 },
    { value: null, error: { code: 'DIVISION_BY_ZERO', message: 'Division by zero' } },
    { value: 2 },
  ]);
  const now = formula.compile('NOW()');
  assert.deepEqual(formula.evaluateMany(now, [{}, {}], environment), [
    { value: environment.now },
    { value: environment.now },
  ]);
});
test('opaque local disposable handles reject serialization, foreign use and disposal', async () => {
  const first = await engine();
  const second = await engine();
  const compiled = first.compile('1');
  assert.equal(JSON.stringify(compiled).includes('"handle":'), false);
  assert.throws(() => second.evaluate(compiled, {}, environment), { code: 'TYPE' });
  compiled.dispose();
  compiled.dispose();
  assert.throws(() => first.evaluate(compiled, {}, environment), { code: 'TYPE' });
  const live = first.compile('2');
  first.dispose();
  live.dispose();
  assert.throws(() => first.evaluate(live, {}, environment), { code: 'TYPE' });
});
test('actual booleans and redacted runtime/descriptor failures', async () => {
  const formula = await engine();
  assert.equal(formula.evaluateBoolean(formula.compile('true'), {}, environment), true);
  assert.throws(() => formula.evaluateBoolean(formula.compile('1'), {}, environment), { code: 'TYPE' });
  const source = formula.compile('VALUE(Secret)');
  assert.throws(
    () => formula.evaluate(source, { Secret: 'secret-record-value' }, environment),
    (error) => error instanceof FormulaError && !JSON.stringify(error).includes('secret-record-value'),
  );
  const proxy = new Proxy(
    {},
    {
      getOwnPropertyDescriptor() {
        throw Error('secret-record-value');
      },
    },
  );
  assert.throws(() => formula.evaluate(source, proxy, environment), { code: 'TYPE' });
});
test('reentry rejects without mutating handles or exposing trap messages', async () => {
  const formula = await engine();
  const compiled = formula.compile('Amount');
  let nested;
  const values = new Proxy(
    { Amount: 3 },
    {
      getOwnPropertyDescriptor(target, key) {
        try {
          formula.compile('4');
        } catch (error) {
          nested = error;
        }
        return Reflect.getOwnPropertyDescriptor(target, key);
      },
    },
  );
  assert.equal(formula.evaluate(compiled, values, environment), 3);
  assert.ok(nested instanceof FormulaError);
  assert.equal(nested.code, 'TYPE');
  assert.equal(formula.evaluate(compiled, { Amount: 5 }, environment), 5);
});
test('real source, VM and output budgets; no ambient clock', async () => {
  await assert.rejects(() => initializeFormula({ limits: { maxNesting: 0 } }), { code: 'LIMIT' });
  const short = await engine({ limits: { maxExpressionBytes: 1 } });
  assert.throws(() => short.compile('10'), { code: 'LIMIT' });
  const steps = await engine({ limits: { maxEvaluationSteps: 2 } });
  assert.throws(() => steps.evaluate(steps.compile('1+2'), {}, environment), { code: 'LIMIT' });
  const output = await engine({ limits: { maxOutputBytes: 4 } });
  assert.throws(() => output.evaluate(output.compile("UPPER('abcdefgh')"), {}, environment), { code: 'LIMIT' });
  const ordinary = await engine();
  assert.throws(() => ordinary.evaluate(ordinary.compile('NOW()'), {}, {}), { code: 'TYPE' });
});
