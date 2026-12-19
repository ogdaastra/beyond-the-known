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
    service?.record('mock_signal_b' as DiscoveryId);
  });
  await page.keyboard.press('Escape');
  const browse = page.getByRole('button', { name: 'Journal' });
  await browse.click();
  const signal = journal.getByRole('checkbox', { name: /Test Signal A/ });
  const other = journal.getByRole('checkbox', { name: /Test Signal B/ });
  const symbol = journal.getByRole('checkbox', { name: /Test Symbol A/ });
  const connect = journal.getByRole('button', { name: 'Connect observations' });
  await signal.press('Space');
  await expect(connect).toBeDisabled();
  await other.check();
  const feedback = journal.getByRole('status');
  const entries = journal.locator('.journal-pages');
  const before = await entries.innerText();
  await connect.click();
  await expect(signal).not.toBeChecked();
  await expect(feedback).toHaveText('Selection cleared.');
  expect(await entries.innerText()).toBe(before);
  await expect(journal.locator('.journal-annotation')).toHaveCount(0);
  await signal.check();
  await expect(feedback).toBeEmpty();
  await symbol.check();
  await connect.press('Enter');
  await expect(journal.getByRole('heading', { name: 'Insights' })).toBeFocused();
  await expect(feedback).toHaveText('New insight recorded.');
  await expect(journal).toContainText('Test Insight');
  await expect(journal.locator('.journal-annotation')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(browse).toBeFocused();
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => (window as JournalWindow).__BTK__?.clock.paused)).toBe(false);
  await expect(page.locator('.save-controls')).toContainText('Saved on this device.');
  await page.reload();
  await page.waitForFunction(() => Boolean((window as JournalWindow).__BTK__));
  await page.keyboard.press('j');
  await expect(journal.locator('.journal-annotation')).toHaveCount(1);
});

test('default basin journal scopes attempt feedback to the open view', async ({ page }) => {
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean((window as JournalWindow).__BTK__));
  const attempt = () =>
    page.evaluate(() => {
      (window as JournalWindow).__BTK__?.bus.emit('discovery:connection-attempted', {
        count: 2,
        insight: null,
      });
    });
  const status = page.getByRole('dialog', { name: 'Journal' }).getByRole('status');
  await attempt();
  await page.keyboard.press('j');
  await expect(status).toBeEmpty();
  await attempt();
  await expect(status).toHaveText('Selection cleared.');
  await page.keyboard.press('Escape');
  await page.keyboard.press('j');
  await expect(status).toBeEmpty();
});
