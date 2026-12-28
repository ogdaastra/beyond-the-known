import { expect, test, type Page } from './play';
import type { Vec3 } from '../../src/contracts';
import { domes, mouth, rise } from '../../src/world/sounding/plan';
import {
  drawLess,
  enter,
  openBuilding,
  face,
  look,
  menu,
  noticed,
  outfit,
  pass,
  prompt,
  thing,
  watchNotices,
  type Host,
} from './field';

const eye = (page: Page) =>
  page.evaluate(() => {
    const p = (window as Host).__BTK__?.render.camera.position;
    if (!p) throw new Error('No camera');
    return { x: p.x, y: p.y, z: p.z };
  });
const height = async (page: Page) => (await eye(page)).y;
/** The floor of a room, by a height over it that is still under the roof. */
const floor = (page: Page, x: number, z: number, below: number) =>
  page.evaluate(([x, z, below]) => (window as Host).__BTK__?.world.heightAt(x, z, below) ?? NaN, [
    x,
    z,
    below,
  ] as const);
/** Go somewhere under all that rock, and wait until the ground there has come in. */
async function down(page: Page, at: Vec3, target: Vec3) {
  await face(page, at, target);
  await expect.poll(() => floor(page, at[0], at[2], at[1]), { timeout: 60000 }).not.toBeNaN();
}
/** Let go of somebody where the water is moving, and it has them before anybody could look. */
async function adrift(page: Page, at: Vec3) {
  await page.evaluate((position) => {
    (window as Host).__BTK__?.bus.emit('debug:teleport-requested', { position });
  }, at);
  await page.waitForFunction(([x, y, z]) => {
    const p = (window as Host).__BTK__?.render.camera.position;
    return !!p && Math.hypot(p.x - x, p.y - y, p.z - z) < 25;
  }, at);
}
const suited = { worn: { body: 'itm_still_suit' }, pack: [] as object[] };

let errors: string[];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 480, height: 270 });
  await enter(page);
  await drawLess(page);
  await watchNotices(page);
});
test.afterEach(() => {
  expect(errors).toEqual([]);
});

test('the sea takes somebody down one hole and warm water brings them up again', async ({
  page,
}) => {
  await outfit(page, suited);
  await adrift(page, [mouth.x + 4, -326, mouth.z]);
  // No key is held. One whole beat of it holds a pull and a rest.
  await pass(page, 12);
  const after = await eye(page);
  expect(after.y).toBeLessThan(-335);
  expect(Math.hypot(after.x - mouth.x, after.z - mouth.z)).toBeLessThan(12);
  await noticed(page, 'takes you along');

  const [x, y, z] = rise[0][3] ?? [0, 0, 0];
  await adrift(page, [x, y - 30, z + 8]);
  const from = await height(page);
  await pass(page, 6);
  expect(await height(page)).toBeGreaterThan(from + 6);
  await noticed(page, 'Warm water');
});

test('there is air under a roof, and in a bladder until it has been breathed', async ({ page }) => {
  // A hand that goes to it takes a moment, in which a slow machine breathes some of what is full.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await outfit(page, suited);
  const gauge = page.locator('.dive-reserve');
  const [dome] = domes;
  if (!dome) throw new Error('No air');
  const [x, level, z] = dome.at;
  await down(page, [x, level - 9, z], [x, level, z - 4]);
  await expect(gauge).toBeVisible();
  await page.keyboard.down('Space');
  await expect.poll(() => height(page), { timeout: 60000 }).toBeGreaterThan(level);
  await page.keyboard.up('Space');
  await expect(gauge).toBeHidden({ timeout: 60000 });
  // It floats them there, under a hundred metres of rock.
  expect(await height(page)).toBeLessThan(level + 1);

  // Another place starts them with full lungs, so some of it has to be breathed first.
  const [bx, bz, rope] = [-158, -532, 5.6];
  await down(page, [bx, -536, bz + 6], [bx, -536, bz]);
  // The middle of it floats a little over the end of its rope.
  const y = (await floor(page, bx, bz, -500)) + rope + 0.7;
  await face(page, [bx + 1.7, y - 1.8, bz + 1.4], [bx, y, bz]);
  await expect(prompt(page)).toContainText('Breathe from it');
  // A slow machine has used some of that before it can press a key, so both happen in one go here.
  await page.evaluate(
    async (position) => {
      const bus = (window as Host).__BTK__?.bus;
      const told = new Set<boolean>();
      bus?.on('ui:notification', ({ text }) => {
        told.add(text.startsWith('Your lungs'));
      });
      bus?.emit('debug:teleport-requested', { position });
      // The first press that counts is the last one.
      for (let i = 0; i < 12 && !told.has(true); i++) {
        const type = i % 2 ? 'keyup' : 'keydown';
        document.dispatchEvent(new KeyboardEvent(type, { code: 'KeyE', key: 'e' }));
        await new Promise(requestAnimationFrame);
      }
      document.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE', key: 'e' }));
    },
    [bx + 1.7, y - 1.8, bz + 1.4] as Vec3,
  );
  await noticed(page, 'Your lungs are full');
  await pass(page, 6);
  // The sea has moved them a little by now.
  await look(page, [bx, y, bz]);
  await expect(prompt(page)).toContainText('Breathe from it');
  await page.keyboard.press('e');
  await expect(prompt(page)).toContainText('It is filling again');
  await expect(gauge).toBeVisible();
});

test('a bell can stand on the lowest floor of all, and be pumped dry there', async ({ page }) => {
  const parts = {
    itm_winnowed_garnet: 4,
    itm_hangwood: 3,
    itm_bladder_skin: 3,
    itm_alloy_plate: 4,
    itm_fused_glass: 2,
    itm_copper_wire: 2,
  };
  await outfit(page, {
    worn: { ...suited.worn, hand: 'itm_assembler', back: 'itm_cargo_frame' },
    pack: Object.entries(parts).map(([item, count]) => ({ item, count })),
    handled: Object.keys(parts),
  });
  const [x, z] = [-130, -520];
  await down(page, [x, -735, z], [x, -745, z - 7]);
  const y = await floor(page, x, z, -735);
  await face(page, [x, y + 0.2, z], [x, y, z - 6]);
  await openBuilding(page);
  await (await thing(page, 'Sea bell')).click();
  await menu(page).getByRole('button', { name: 'Place', exact: true }).click();
  await expect(menu(page)).toBeHidden();
  await page.waitForFunction(() => !!document.pointerLockElement);
  await expect(page.locator('.build-prompt')).toContainText('E · Build sea bell');
  await page.keyboard.press('e');

  const [ox, oy, oz] = await page.evaluate(async () => {
    const store = (window as Host).__BTK__?.persistence;
    const slot = 'main_slot_1' as Parameters<NonNullable<typeof store>['load']>[0];
    if (!store) throw new Error('No store');
    const built = async () => {
      (window as Host).__BTK__?.bus.emit('save:requested', { reason: 'manual' });
      await new Promise((resolve) => setTimeout(resolve, 200));
      const envelope = JSON.parse(await store.exportSlot(slot)) as {
        sections: { expedition: { data: { habitats: { origin: Vec3 }[] } } };
      };
      return envelope.sections.expedition.data.habitats[0]?.origin;
    };
    for (let i = 0; i < 60; i++) {
      const at = await built();
      if (at) return at;
    }
    throw new Error('Nothing was built');
  });

  // It is full of the sea until somebody in it works the pump. It was built with its door to them,
  // so the lever beside the door is behind them and to one side.
  const wet = () =>
    page.evaluate((at) => (window as Host).__BTK__?.world.sampleWater(at).submerged, [
      ox,
      oy + 1.2,
      oz,
    ] as Vec3);
  expect(await wet()).toBe(true);
  await face(page, [ox - 0.3, oy + 0.1, oz + 0.3], [ox + 0.94, oy + 1.32, oz - 0.75]);
  await expect(prompt(page)).toContainText('Drain the bell');
  await page.keyboard.press('e');
  await expect.poll(wet, { timeout: 60000 }).toBe(false);
  await expect(page.locator('.dive-reserve')).toBeHidden({ timeout: 60000 });
});
