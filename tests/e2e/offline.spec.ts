import { expect, test } from './play';

test('a copy made on the title opens without a connection, and has every file', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Play offline' }).click();
  await expect(page.getByText('Plays without internet')).toBeVisible({ timeout: 60_000 });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('button', { name: 'New game', exact: true })).toBeVisible();
  await expect(page.getByText('Plays without internet')).toBeVisible();
  const missing = await page.evaluate(async () => {
    const cache = await caches.open('offline-copy');
    const list = await cache.match('/offline-files.json');
    const files = (await list?.json()) as Record<string, [hash: string, size: number]>;
    const wrong: string[] = [];
    for (const [path, [, size]] of Object.entries(files)) {
      if (!/\.(bin|json|js|glb|wasm)$/.test(path)) continue;
      const answer = await fetch(path).catch(() => null);
      if ((await answer?.arrayBuffer())?.byteLength !== size) wrong.push(path);
    }
    return wrong;
  });
  expect(missing).toEqual([]);
});
