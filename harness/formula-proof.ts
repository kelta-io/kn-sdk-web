const button = document.querySelector<HTMLButtonElement>('#run');
const result = document.querySelector<HTMLOutputElement>('#result');
button?.addEventListener('click', async () => {
  if (!result) return;
  try {
    const { initializeFormula, runFormulaDiagnostics } = await import('@kn/formula');
    const report = await runFormulaDiagnostics();
    const engine = await initializeFormula();
    try {
      const environment = { now: '2026-11-03T00:30:00.123Z', tz: 'America/New_York' };
      const exact = engine.evaluate(engine.compile('9007199254740993 + 1'), {}, environment);
      const today = engine.evaluate(engine.compile('TODAY()'), {}, environment);
      let reads = 0;
      const values = Object.defineProperty({}, 'Hidden', {
        get() {
          reads++;
          throw Error('private');
        },
      });
      const lazy = engine.evaluate(engine.compile('IF(true,1,Hidden)'), values, environment);
      result.textContent = JSON.stringify({ report, exact, today, lazy, reads, metadata: engine.metadata });
    } finally {
      engine.dispose();
    }
  } catch (error) {
    // Fixed public fixtures only: preserve the cause when the artifact proof fails.
    result.textContent = JSON.stringify({
      passed: false,
      error: error instanceof Error ? `${error.name}: ${error.message}` : 'Unknown proof failure',
    });
  }
});

// This external, same-origin fixture exercises the browser policy instead of CDP evaluation.
document.querySelector('#eval-probe')?.addEventListener('click', () => {
  const output = document.querySelector('#eval-result');
  if (!output) return;
  try {
    // biome-ignore lint/security/noGlobalEval: deliberate negative CSP probe in the test harness.
    globalThis.eval('1 + 1');
    output.textContent = 'allowed';
  } catch {
    output.textContent = 'blocked';
  }
});
