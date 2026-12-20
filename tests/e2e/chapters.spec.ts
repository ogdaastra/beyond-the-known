import { expect, test } from '@playwright/test';
import type { GameServices, DiscoveryId } from '../../src/contracts';

test('the chapter reader links back to the exact observation and survives reload', async ({
  page,
}) => {
  test.slow();
  await page.setViewportSize({ width: 960, height: 540 });
  await page.goto('/?debug');
  await page.waitForFunction(() =>
    Boolean((window as Window & { __BTK__?: GameServices }).__BTK__),
  );
  await page.keyboard.press('j');
  const story = page.locator('.journal-log');
  await expect(story).toHaveCount(0);
  await page.keyboard.press('j');
  await page.evaluate(() => {
    const g = (window as Window & { __BTK__?: GameServices }).__BTK__;
    if (!g) throw new Error('Boot failed');
    for (const item of g.content.bundle.discoveries) g.discovery.record(item.id as DiscoveryId);
    g.bus.emit('save:requested', { reason: 'checkpoint' });
  });
  await expect(page.locator('.save-controls')).toContainText('Saved on this device');
  await page.reload();
  await page.waitForFunction(() =>
    Boolean((window as Window & { __BTK__?: GameServices }).__BTK__),
  );
  await page.keyboard.press('j');
  const chapter = page.getByLabel('Story chapter');
  await expect(chapter.locator('option')).toHaveCount(5);
  await chapter.selectOption('1');
  const entry = page.getByLabel('Recorded moment');
  await entry.selectOption({ index: 1 });
  const pageTitle = await story.locator('h4').textContent();
  await expect(story.locator('.log-content p').first()).not.toBeEmpty();
  await story.getByText('Show evidence').click();
  const target = page.locator('.journal-book input:focus');
  await expect(target).toBeInViewport();
  await target.check();
  await page.getByLabel('Journal section').selectOption('story-record');
  await expect(story.locator('h4')).toHaveText(pageTitle ?? '');
  await expect(page.getByText('1 selected')).toBeVisible();
});
