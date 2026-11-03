import { createHash } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import manifest from '../../packages/formula/wasm/manifest.json' with { type: 'json' };

test('formula editor loads exact WASM only after explicit preview under CSP and Trusted Types', async ({ page }) => {
  const failures: string[] = [];
  const wasm: Promise<string>[] = [];
  page.on('pageerror', (error) => failures.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') failures.push(message.text());
  });
  page.on('response', (response) => {
    if (response.url().endsWith('.wasm'))
      wasm.push(response.body().then((bytes) => createHash('sha256').update(bytes).digest('hex')));
  });
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => console.error(`CSP:${event.violatedDirective}`));
  });
  const response = await page.goto('/?story=blocks-formula-editor--default');
  const policy = response?.headers()['content-security-policy'] ?? '';
  expect(policy).toContain("script-src 'self' 'wasm-unsafe-eval'");
  expect(policy).toContain("require-trusted-types-for 'script'");
  expect(policy).not.toContain("'unsafe-eval'");
  await expect(page.getByTestId('formula-editor')).toBeVisible();
  expect(wasm).toHaveLength(0);
  await page.getByRole('button', { name: 'Check formula' }).click();
  await expect(page.getByTestId('formula-check-result')).toContainText('Formula is valid');
  await expect(page.getByTestId('formula-check-result')).toContainText('America/New_York');
  expect(wasm).toHaveLength(0);
  await page.getByRole('button', { name: 'Preview' }).click();
  await expect(page.getByTestId('formula-preview')).toHaveText('9007199254740994');
  expect(await Promise.all(wasm)).toEqual([manifest.files['core_formula_wasm_bg.wasm']]);
  const result = await new AxeBuilder({ page })
    .disableRules(['region', 'landmark-one-main', 'page-has-heading-one'])
    .analyze();
  expect(result.violations.filter((item) => item.impact === 'serious' || item.impact === 'critical')).toEqual([]);
  expect(failures).toEqual([]);
});

test('invalid and unavailable checks retain the draft; existing fields keep their declared type', async ({ page }) => {
  await page.goto('/?story=blocks-formula-editor--invalid');
  await page.getByRole('button', { name: 'Check formula' }).click();
  await page.getByRole('button', { name: /Expected an operand/ }).click();
  await expect(page.getByRole('textbox', { name: /expression/i })).toBeFocused();
  await expect(page.getByRole('textbox', { name: /expression/i })).toHaveValue('Amount +');
  await expect(page.getByRole('button', { name: 'Preview' })).toBeDisabled();
  await page.goto('/?story=blocks-formula-editor--service-error');
  await page.getByRole('button', { name: 'Check formula' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByRole('textbox', { name: /expression/i })).toHaveValue('Amount + 1');
  await page.goto('/?story=blocks-formula-editor--existing');
  await expect(page.getByRole('combobox', { name: /result type/i })).toBeDisabled();
});

test('pending and disabled states prevent another check or premature preview', async ({ page }) => {
  await page.goto('/?story=blocks-formula-editor--loading');
  await page.getByRole('button', { name: 'Check formula' }).click();
  await expect(page.getByTestId('formula-editor')).toHaveAttribute('aria-busy', 'true');
  await expect(page.getByRole('button', { name: 'Checking formula…' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Preview' })).toBeDisabled();
  await page.goto('/?story=blocks-formula-editor--disabled');
  await expect(page.getByRole('textbox', { name: /expression/i })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Check formula' })).toBeDisabled();
});

test('real WASM runtime errors remain typed null with the authoritative diagnostic', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/?story=blocks-formula-editor--runtime-error');
  await page.getByRole('button', { name: 'Check formula' }).click();
  await expect(page.getByTestId('formula-check-result')).toContainText('Formula is valid');
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  const preview = page.getByTestId('formula-preview');
  await expect(preview.locator('output')).toHaveText('No value (null)');
  await expect(preview).toContainText('Division by zero');
  await expect(preview).not.toContainText('#ERROR');
  expect(errors).toEqual([]);
});
