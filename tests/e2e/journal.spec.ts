import { expect, test } from '@playwright/test';
import type { DiscoveryId, GameServices } from '../../src/contracts';

type JournalWindow = Window & { __BTK__?: GameServices; changes?: string[] };

test('journal pauses, emits once per transition and shows only recorded evidence', async ({
  page,
}) => {
  await page.goto('/?debug&content=mock');
  await page.waitForFunction(() => Boolean((window as JournalWindow).__BTK__));
  await page.evaluate(() => {
    const w = window as JournalWindow;
    w.changes = [];
    w.__BTK__?.bus.on('journal:opened', () => w.changes?.push('open'));
    w.__BTK__?.bus.on('journal:closed', () => w.changes?.push('close'));
  });
  const journal = page.getByRole('dialog', { name: 'Journal' });
  await page.keyboard.press('j');
  await expect(journal).toContainText('No observations recorded');
  await expect(journal.getByRole('button', { name: 'Back' })).toBeFocused();
  expect(await page.evaluate(() => (window as JournalWindow).__BTK__?.clock.paused)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(journal).toBeHidden();
  await page.evaluate(() => {
    const game = (window as JournalWindow).__BTK__;
    game?.discovery.record('mock_signal_a' as DiscoveryId);
  });
  await page.keyboard.press('j');
  await expect(journal).toContainText('Test Range');
  await expect(journal).toContainText('Test Signal A');
  await expect(journal).not.toContainText('Test Symbol A');
  await expect(journal).not.toContainText('Insights');
  await page.keyboard.press('j');
  await expect(journal).toBeHidden();
  expect(await page.evaluate(() => (window as JournalWindow).changes)).toEqual([
    'open',
    'close',
    'open',
    'close',
  ]);
  await page.evaluate(() => {
    const service = (window as JournalWindow).__BTK__?.discovery;
    service?.record('mock_symbol_a' as DiscoveryId);
    service?.proposeConnection(['mock_signal_a' as DiscoveryId, 'mock_symbol_a' as DiscoveryId]);
  });
  await page.keyboard.press('Escape');
  const browse = page.getByRole('button', { name: 'Journal' });
  await browse.click();
  await expect(journal).toContainText('Test Insight');
  await page.keyboard.press('Escape');
  await expect(browse).toBeFocused();
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => (window as JournalWindow).__BTK__?.clock.paused)).toBe(false);
});
