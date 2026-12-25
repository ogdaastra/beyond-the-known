import { expect, test } from './play';
import { enter, face, gather, make, menu, nearest, prompt, save, site } from './field';

test(
  'materials become a tool that opens new ground, and all of it is kept',
  { tag: '@long' },
  async ({ page }) => {
    await page.setViewportSize({ width: 640, height: 360 });
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await enter(page);

    // The hard crystal asks for something the player does not have yet.
    const spar = await nearest(page, 'dep_clear_spar');
    await site(page, ...spar);
    await expect(prompt(page)).toContainText('needs a Survey pick');
    await expect(prompt(page)).toHaveAttribute('data-blocked', '');

    await gather(page, await nearest(page, 'dep_horn_fibre'), /Gather Horn plant/i, /Horn fibre/i);
    await gather(page, await nearest(page, 'dep_iron_slate'), /Gather Iron slate/i, /Iron slate/i);
    await gather(
      page,
      await nearest(page, 'dep_iron_slate', 1),
      /Gather Iron slate/i,
      /4 in pack|of/i,
    );

    await face(page, [27.9, 8.3, 85.2], [29.7, 9.4, 85.2]);
    await expect(prompt(page)).toContainText('Fabricator');
    await page.keyboard.press('e');
    await expect(menu(page)).toBeVisible();
    await expect(page.locator('.pause-menu')).toBeHidden();
    await make(page, 'Horn cord');
    await make(page, 'Alloy plate');
    await make(page, 'Survey pick');
    await page.keyboard.press('Escape');
    await expect(menu(page)).toBeHidden();
    await page.keyboard.press('i');
    await menu(page).getByRole('button', { name: 'Survey pick' }).first().click();
    // Nothing was in the hand, so it went straight there.
    await expect(menu(page).getByRole('button', { name: 'Take off', exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu(page)).toBeHidden();
    await expect(page.locator('.pause-menu')).toBeHidden();
    if (!(await page.evaluate(() => !!document.pointerLockElement)))
      await page.locator('#game-canvas').click();
    await page.waitForFunction(() => !!document.pointerLockElement);

    // Same crystal, new answer.
    await gather(page, spar, /Gather Clear spar/i, /Clear spar/i);

    await save(page);
    await enter(page);
    await page.keyboard.press('i');
    await expect(menu(page)).toBeVisible();
    await expect(menu(page).getByRole('button', { name: /Clear spar/ })).toBeVisible();
    await expect(menu(page).getByRole('button', { name: 'Survey pick' })).toHaveCount(1);
    await page.keyboard.press('i');
    await expect(menu(page)).toBeHidden();
    // The worked site is still resting after the reload.
    await site(page, ...spar);
    await expect(prompt(page)).toBeHidden();
    expect(errors).toEqual([]);
  },
);
