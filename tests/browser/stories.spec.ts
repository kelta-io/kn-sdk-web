import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

/**
 * Every story of the catalog, through the built harness under the shell CSP (spec p1/11,
 * Catalog v0):
 * - no CSP or Trusted Types violation and no uncaught error;
 * - no serious or critical axe violation (WCAG 2.0, 2.1, 2.2 A and AA);
 * - visual snapshots, light and dark, for the stories listed in VISUAL.
 */

/** Story ids with a visual baseline: the token sheet and the five blocks (Q18 as amended). */
const VISUAL = new Set<string>([
  'ui-tokens--sheet',
  'blocks-record-list--default',
  'blocks-record-detail--default',
  'blocks-record-form--default',
  'blocks-field-value--every-type',
  'blocks-field-control--every-type',
]);

/** Rules about a whole page, which an isolated component cannot meet. */
const PAGE_RULES = ['region', 'landmark-one-main', 'page-has-heading-one', 'landmark-unique'];

async function storyIds(page: Page): Promise<string[]> {
  await page.goto('/');
  const text = await page.locator('#story-index').textContent();
  return JSON.parse(text ?? '[]') as string[];
}

async function open(page: Page, id: string, theme: 'light' | 'dark'): Promise<() => string[]> {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(`uncaught: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') {
      problems.push(`console: ${message.text()}`);
    }
  });
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      console.error(`CSP violation: ${event.violatedDirective} ${event.blockedURI}`);
    });
  });
  await page.goto(`/?story=${encodeURIComponent(id)}&theme=${theme}`);
  await page.locator('#root > *').first().waitFor({ state: 'attached' });
  // Overlays and toasts settle after their first frame.
  await page.waitForTimeout(250);
  return () => problems;
}

test('the harness lists stories', async ({ page }) => {
  const ids = await storyIds(page);
  expect(ids.length).toBeGreaterThan(0);
  for (const id of VISUAL) {
    if (!ids.includes(id)) {
      test.info().annotations.push({ type: 'pending', description: `no story ${id} yet` });
    }
  }
});

test('no story violates the shell CSP or fails axe', async ({ page }) => {
  test.setTimeout(10 * 60_000);
  const ids = await storyIds(page);
  const failures: string[] = [];
  for (const id of ids) {
    const fresh = await page.context().newPage();
    const problems = await open(fresh, id, 'light');
    const axe = await new AxeBuilder({ page: fresh })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .disableRules(PAGE_RULES)
      .analyze();
    const serious = axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    for (const violation of serious) {
      failures.push(`${id}: axe ${violation.id} (${violation.impact}): ${violation.help}`);
    }
    for (const problem of problems()) {
      failures.push(`${id}: ${problem}`);
    }
    await fresh.close();
  }
  expect(failures, failures.join('\n')).toEqual([]);
});

for (const id of VISUAL) {
  for (const theme of ['light', 'dark'] as const) {
    test(`visual ${id} ${theme}`, async ({ page }) => {
      const ids = await storyIds(page);
      test.skip(!ids.includes(id), `no story ${id} yet`);
      await open(page, id, theme);
      await expect(page.locator('#root')).toHaveScreenshot(`${id}-${theme}.png`);
    });
  }
}
