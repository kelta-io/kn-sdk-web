import { createHash } from 'node:crypto';
import { expect, test } from '@playwright/test';
import manifest from '../../packages/formula/wasm/manifest.json' with { type: 'json' };

test('the lazy public facade runs the exact shipped WASM under the shell CSP', async ({ page }) => {
  const violations: string[] = [];
  const errors: string[] = [];
  const wasm: string[] = [];
  const hashes: Promise<string>[] = [];
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => console.error(`CSP:${event.violatedDirective}`));
  });
  page.on('console', (message) => {
    if (message.type() === 'error') violations.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (response) => {
    if (response.url().endsWith('.wasm')) {
      wasm.push(response.headers()['content-type'] ?? '');
      hashes.push(response.body().then((bytes) => createHash('sha256').update(bytes).digest('hex')));
    }
  });
  const response = await page.goto('/formula.html');
  const policy = response?.headers()['content-security-policy'] ?? '';
  expect(policy).toContain("script-src 'self' 'wasm-unsafe-eval'");
  expect(policy).not.toContain("'unsafe-eval'");
  expect(policy).toContain("require-trusted-types-for 'script'");
  expect(wasm).toEqual([]);
  await page.getByRole('button', { name: 'Run formula proof' }).click();
  await expect(page.locator('#result')).toContainText('"passed":true');
  const result = JSON.parse((await page.locator('#result').textContent()) ?? '');
  expect(result.report.failureCount).toBe(0);
  expect(result.report.files.map((file: { total: number }) => file.total)).toEqual([44, 91, 92, 138]);
  expect(result).toMatchObject({
    exact: '9007199254740994',
    today: '2026-11-02',
    lazy: 1,
    reads: 0,
    metadata: { engineVersion: '1.0.0', tzdbVersion: '2026e' },
  });
  expect(wasm).toEqual(['application/wasm']);
  expect(await Promise.all(hashes)).toEqual([manifest.files['core_formula_wasm_bg.wasm']]);
  expect(violations).toEqual([]);
  expect(errors).toEqual([]);
});

test('the WASM policy continues to block JavaScript code generation', async ({ page }) => {
  await page.goto('/formula.html');
  await page.getByRole('button', { name: 'Probe blocked JavaScript eval' }).click();
  await expect(page.locator('#eval-result')).toHaveText('blocked');
});
