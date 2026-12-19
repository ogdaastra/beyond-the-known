// Run after the composition root is wired and the production build is ready.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { preview } from 'vite';

const server = await preview({ preview: { host: '127.0.0.1', port: 4198, strictPort: true } });
try {
  const executablePath = process.env['PLAYWRIGHT_CHROMIUM_PATH'];
  const browser = await chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1120, height: 630 },
      deviceScaleFactor: 2,
      reducedMotion: 'reduce',
    });
    const errors: string[] = [];
    const models = new Set<string>();
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    page.on('request', (request) => {
      if (request.url().endsWith('.glb')) models.add(request.url());
    });
    async function capture(id: string) {
      await page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() =>
              requestAnimationFrame(() => {
                resolve();
              }),
            ),
          ),
      );
      await page.screenshot({ path: '.previews/' + id + '.png' });
    }
    const url = 'http://127.0.0.1:4198/';
    await page.goto(url);
    await page.getByText('Saves', { exact: true }).first().waitFor();
    await capture('before');
    assert.equal(models.size, 0);
    await page.goto(url + '?lookdev');
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    await button('Kit').waitFor();
    assert.equal(models.size, 18);
    assert.equal(await page.locator('.save-controls').count(), 0);
    await capture('kit');
    await button('Wildlife').click();
    await capture('wildlife');
    await button('Materials').click();
    await capture('materials');
    await button('Water').click();
    const path = page.getByRole('slider', { name: 'Sight path through water in metres' });
    assert.equal(await path.inputValue(), '12');
    const level = page.locator('.water-review > div span').nth(2);
    assert.equal(await level.textContent(), '#326474');
    await capture('water');
    await path.press('End');
    assert.equal(await level.textContent(), '#0B182A');
    await path.press('Home');
    assert.equal(await level.textContent(), '#80BDB2');
    await button('Kit').click();
    assert.equal(await path.isVisible(), false);
    await button('LOD 0').click();
    await button('LOD 1').waitFor();
    await capture('far');
    await page.getByRole('link', { name: 'Exit' }).click();
    await page.locator('.save-controls').waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
} finally {
  await server.close();
}
