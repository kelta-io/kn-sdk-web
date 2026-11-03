import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('computed record reading stays exact, readonly and accessible without loading WASM', async ({ page }) => {
  const wasm: string[] = [];
  page.on('request', (request) => {
    if (request.url().endsWith('.wasm')) wasm.push(request.url());
  });
  await page.goto('/?story=blocks-record-list--computed-values');
  await expect(page.getByTestId('row-0')).toContainText('9007199254740993.0000000000001');
  await expect(page.getByRole('status')).toContainText('Division by zero');
  await expect(page.getByTestId('header-exact').getByRole('button')).toHaveCount(0);
  await page.goto('/?story=blocks-record-detail--computed-values');
  await expect(page.getByTestId('field-values')).toContainText('9007199254740993.0000000000001');
  await expect(page.getByTestId('inline-field-exact')).toHaveCount(0);
  await expect(page.getByRole('status')).toContainText('DIVISION_BY_ZERO');
  await expect(page.getByTestId('field-values')).not.toContainText('#ERROR');
  await page.goto('/?story=blocks-field-control--computed-values');
  await expect(page.getByTestId('field-exact')).toHaveText('9007199254740993.0000000000001');
  await expect(page.getByRole('textbox')).toHaveCount(0);
  await expect(page.getByRole('spinbutton')).toHaveCount(0);
  const axe = await new AxeBuilder({ page })
    .disableRules(['region', 'landmark-one-main', 'page-has-heading-one'])
    .analyze();
  expect(axe.violations.filter((value) => value.impact === 'serious' || value.impact === 'critical')).toEqual([]);
  expect(wasm).toEqual([]);
});
test('unsaved collection formula editor edits without dispatch or WASM', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (request) => {
    if (request.url().endsWith('.wasm') || request.url().includes('/api/formula-checks')) requests.push(request.url());
  });
  await page.goto('/?story=blocks-formula-editor--collection-draft');
  await page.getByRole('textbox', { name: /expression/i }).fill('Amount + 2');
  await expect(page.getByRole('textbox', { name: /expression/i })).toHaveValue('Amount + 2');
  await expect(page.getByRole('button', { name: 'Check formula' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Preview', exact: true })).toBeDisabled();
  await expect(page.getByText('Save the collection before checking or previewing this expression.')).toBeVisible();
  expect(requests).toEqual([]);
});

test('decimal numeric formatters keep pennies in the pinned browser Intl implementation', async ({ page }) => {
  await page.goto('/?story=blocks-field-value--precise-currency');
  await expect(page.getByTestId('precise-currency')).toHaveText('$1,234,567,890,123,456.12');
  await expect(page.getByTestId('precise-number')).toHaveText('1,234,567,890,123,456.12');
  await expect(page.getByTestId('precise-percent')).toHaveText('1,234,567,890,123,456.12%');
});
