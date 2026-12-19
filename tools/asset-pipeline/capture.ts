import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const server = await createServer({
  server: { host: '127.0.0.1', port: 5198, strictPort: true, hmr: false },
});
await server.listen();
try {
  const executablePath = process.env['PLAYWRIGHT_CHROMIUM_PATH'];
  const browser = await chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1200, height: 600 },
      deviceScaleFactor: 2,
    });
    page.on('pageerror', (error) => {
      console.error(error);
    });
    await page.route('**/plate?*', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><body><script type="module" src="/tools/asset-pipeline/plate.ts"></script></body>',
      }),
    );
    for (const level of ['blocks', 'lod0', 'lod1']) {
      await page.goto('http://127.0.0.1:5198/plate?' + level);
      const body = page.locator('body[data-render]');
      await body.waitFor();
      console.info(level, await body.getAttribute('data-render'));
      await page.screenshot({ path: '.previews/' + level + '.png' });
    }
  } finally {
    await browser.close();
  }
} finally {
  await server.close();
}
