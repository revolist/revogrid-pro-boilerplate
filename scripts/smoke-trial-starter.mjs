import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from 'playwright';

export async function smokeTrialStarter(example, url) {
  assert.ok(['tree', 'pivot'].includes(example), 'Expected tree or pivot');
  const target = new URL(url);
  assert.ok(
    ['localhost', '127.0.0.1', '[::1]'].includes(target.hostname),
    'Use a locally served starter',
  );
  const engine = process.env.STARTER_BROWSER === 'webkit' ? webkit : chromium;
  const browser = await engine.launch({
    ...(engine === chromium && process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
      : {}),
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1100, height: 800 },
    });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    page.on('response', (response) => {
      if (
        new URL(response.url()).origin === target.origin &&
        response.status() >= 400
      ) {
        errors.push(`${response.status()} ${response.url()}`);
      }
    });
    await page.goto(url);
    const grid = page.locator('revo-grid[theme="material"]');
    await grid.waitFor({ state: 'visible', timeout: 45_000 });
    assert.ok((await grid.boundingBox()).height > 0);
    if (example === 'tree') {
      const alice = grid.getByText('Alice', { exact: true });
      const engineering = grid.getByText('Engineering', { exact: true });
      await alice.waitFor();
      await page.getByText('Collapse All', { exact: true }).click();
      await alice.waitFor({ state: 'hidden' });
      await engineering.waitFor();
      await page.getByText('Expand All', { exact: true }).click();
      await alice.waitFor();
    } else {
      await grid.getByText('North', { exact: true }).waitFor();
      await grid.getByText('1200', { exact: true }).waitFor();
      await page.getByRole('tab', { name: 'Display' }).click();
      await page.getByRole('checkbox', { name: 'Grand totals' }).check();
      // Independent input totals: 1200 + 800 + 950 + 1100 + 700 + 600 = 5350;
      // quantity: 10 + 20 + 8 + 25 + 6 + 15 = 84.
      await grid.getByText('Grand Total', { exact: true }).waitFor();
      await grid.getByText('5350', { exact: true }).waitFor();
      await grid.getByText('84', { exact: true }).waitFor();
    }
    assert.deepEqual(errors, [], 'Unexpected browser or request errors');
    console.log(`${example} passed in ${engine.name()} ${browser.version()}`);
  } finally {
    await browser.close();
  }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const [, , example, url] = process.argv;
  await smokeTrialStarter(example, url);
}
