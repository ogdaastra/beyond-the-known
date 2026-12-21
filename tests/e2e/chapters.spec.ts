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
  const entry = page.getByLabel('Recorded moment');
  const groups = await chapter
    .locator('option')
    .evaluateAll((items) => items.map((item) => item.getAttribute('value') ?? ''));
  expect(groups.filter((value) => value !== '0')).toEqual(['1', '2', '3', '4']);
  // Field notes only exist while some recorded finds have no assigned chapter.
  const expected = await page.evaluate(() =>
    (window as Window & { __BTK__?: GameServices }).__BTK__?.discovery
      .recordedDiscoveries()
      .map((r) => r.discovery)
      .sort(),
  );
  const shown: string[] = [];
  for (const group of groups) {
    await chapter.selectOption(group);
    const records = await entry
      .locator('option')
      .evaluateAll((items) => items.map((item) => item.getAttribute('value') ?? ''));
    expect(records.length).toBeGreaterThan(0);
    shown.push(...records);
  }
  expect(shown.sort()).toEqual(expected);
  await chapter.selectOption('1');
  const first = await page.evaluate(() =>
    (
      window as Window & { __BTK__?: GameServices }
    ).__BTK__?.content.bundle.story?.[0]?.chapters.find((c) => c.number === 1),
  );
  if (!first) throw new Error('Missing chapter');
  const overview = story.locator('.log-overview');
  await expect(overview.locator('summary')).toHaveText(first.title);
  await overview.locator('summary').click();
  await expect(overview.locator('p')).toHaveText(first.summary);
  await expect(overview.locator('p')).toBeVisible();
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
