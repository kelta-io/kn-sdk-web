import { expect, test } from '@playwright/test';

/**
 * The `rich_text` control under the shell CSP and its Trusted Types `default` policy (spec p2/05
 * D10): Lexical loads, reads the value, takes typing, formatting and an HTML paste, and no CSP or
 * Trusted Types violation and no console error happens on the way. The story check opens each
 * story only briefly; this one waits for the lazy editor and drives it.
 */
test('the rich_text editor edits and pastes HTML without a Trusted Types violation', async ({ page }) => {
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
  await page.goto('/?story=blocks-field-control--extended-types&theme=light');
  const editor = page.getByTestId('field-about');
  await expect(editor).toHaveAttribute('contenteditable', 'true');
  await expect(editor).toContainText('A bright hall by the water.');
  await expect(editor.locator('strong')).toHaveText('bright');
  await expect(editor.locator('li')).toHaveCount(2);

  await editor.locator('li').last().click();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Garden');
  await expect(editor.locator('li')).toHaveCount(3);
  await page.keyboard.press('ControlOrMeta+a');
  await page.getByRole('button', { name: 'Italic' }).click();
  await expect(page.getByRole('button', { name: 'Italic' })).toHaveAttribute('aria-pressed', 'true');

  // A paste with HTML goes through the inert reader: the formatting stays, the script never runs.
  await editor.locator('p').first().click();
  await page.keyboard.press('End');
  await editor.evaluate((element) => {
    const data = new DataTransfer();
    data.setData('text/html', '<b>Pasted</b><img src=x onerror="window.__pasted=1"><script>window.__pasted=1</script>');
    data.setData('text/plain', 'Pasted');
    element.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect(editor.locator('strong', { hasText: 'Pasted' })).toHaveCount(1);
  await expect(editor.locator('img, script')).toHaveCount(0);
  expect(await page.evaluate(() => (window as { __pasted?: number }).__pasted)).toBeUndefined();
  expect(problems).toEqual([]);
});
