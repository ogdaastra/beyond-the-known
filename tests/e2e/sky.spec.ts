import { inflateSync } from 'node:zlib';
import { expect, showPicture, test, type Page } from './play';
import type { WebGLRenderer } from 'three';
import type { Vec3 } from '../../src/contracts';
import { enter, face, outfit, pass, prompt, save, type Host } from './field';

test.use({ picture: 'sometimes' });

const notices = (page: Page) => page.locator('.hud-notifications');
const sky = (page: Page) =>
  page.evaluate(() => {
    const now = (window as Host).__BTK__?.sky;
    if (!now) throw new Error('No sky');
    const { seconds, phase, weather, daylight, rain, front, gloom } = now;
    return { seconds, phase, weather, daylight, rain, front, gloom, height: now.sun[1] };
  });
const drawn = (page: Page, name: string) =>
  page.evaluate((name) => {
    let found = false;
    (window as Host).__BTK__?.render.scene.traverse((object) => {
      if (object.name === name && object.visible) found = true;
    });
    return found;
  }, name);

/**
 * From here on a picture has the sky in it and nothing else. The first picture of the land takes
 * seconds without a graphics card, and over half a minute on GitHub, for shaders nobody looks at.
 */
const onlySky = (page: Page) =>
  page.evaluate(() => {
    const { renderer } = (window as Host).__BTK__?.render as unknown as {
      renderer?: WebGLRenderer;
    };
    if (!renderer) throw new Error('No renderer');
    const draw = renderer.renderBufferDirect.bind(renderer);
    renderer.renderBufferDirect = (...args) => {
      if (['day-sky', 'sky-phenomena', 'stars'].includes(args[4].name)) draw(...args);
    };
  });

/** Mean of each colour over the upper half of the sky, without the readout and pills that hang over it. */
async function above(page: Page): Promise<readonly [r: number, g: number, b: number]> {
  const png = await showPicture(page, () =>
    page.screenshot({
      clip: { x: 0, y: 0, width: 640, height: 130 },
      style: '#ui-root, #ui-root * { visibility: hidden !important }',
    }),
  );
  const parts: Buffer[] = [];
  let channels = 3;
  let width = 0;
  for (let at = 8; at < png.length;) {
    const length = png.readUInt32BE(at);
    const kind = png.toString('latin1', at + 4, at + 8);
    const data = png.subarray(at + 8, at + 8 + length);
    if (kind === 'IHDR') {
      width = data.readUInt32BE(0);
      channels = data[9] === 6 ? 4 : 3;
    } else if (kind === 'IDAT') parts.push(data);
    at += length + 12;
  }
  const raw = inflateSync(Buffer.concat(parts));
  const stride = width * channels;
  const row = Buffer.alloc(stride);
  const sum = [0, 0, 0];
  let count = 0;
  for (let y = 0; y * (stride + 1) < raw.length; y++) {
    const start = y * (stride + 1);
    const filter = raw[start];
    const last = Buffer.from(row);
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? (row[x - channels] ?? 0) : 0;
      const b = last[x] ?? 0;
      const c = x >= channels ? (last[x - channels] ?? 0) : 0;
      const p = a + b - c;
      const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
      const paeth = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      const guess = [0, a, b, (a + b) >> 1, paeth][filter ?? 0] ?? 0;
      row[x] = ((raw[start + 1 + x] ?? 0) + guess) & 255;
      if (x % channels < 3) sum[x % channels] = (sum[x % channels] ?? 0) + (row[x] ?? 0);
    }
    count += width;
  }
  const [r = 0, g = 0, b = 0] = sum.map((total) => total / count);
  return [r, g, b];
}
const bright = ([r, g, b]: readonly [number, number, number]) => (r + g + b) / 3;

const home = {
  id: 1,
  origin: [16, 8.1, 89],
  heading: 0,
  charge: 26,
  storage: [],
  pieces: [
    { id: 1, module: 'hab_room', x: 0, y: 0, z: 0, turn: 0, host: null, bay: null, depth: 0 },
    { id: 2, module: 'hab_airlock', x: 0, y: 0, z: -4.5, turn: 1, host: null, bay: null, depth: 0 },
    { id: 3, module: 'hab_solar', x: -7, y: 0, z: 0, turn: 0, host: null, bay: null, depth: 0 },
    { id: 4, module: 'hab_bunk', x: 0, y: 0, z: 0, turn: 0, host: 1, bay: 1, depth: 0 },
  ],
};

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
});

const outside: Vec3 = [16, 8.1, 80];
const overhead: Vec3 = [0, 18, 20];

test(
  'the evening is warmer than the day, and the night is dark but not black',
  { tag: '@long' },
  async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await enter(page);
    await onlySky(page);
    await face(page, outside, overhead);
    const day = await above(page);

    // A few seconds before the light starts to go, and then with the game's own clock.
    await outfit(page, {}, 910);
    const before = await sky(page);
    await expect(notices(page)).toContainText('The light is going.', { timeout: 180000 });
    const dusk = await sky(page);
    expect(dusk.phase).toBe('dusk');
    expect(dusk.height).toBeLessThan(before.height);
    await face(page, outside, overhead);
    const evening = await above(page);
    // Warmer than the day, before it is any darker than it has to be.
    expect(evening[0] / evening[2]).toBeGreaterThan(day[0] / day[2]);

    await outfit(page, {}, 1230);
    await expect.poll(() => drawn(page, 'stars')).toBe(true);
    await face(page, outside, overhead);
    const night = await above(page);
    expect(bright(night)).toBeLessThan(bright(day) * 0.6);
    // Dark, and still possible to see by.
    expect(bright(night)).toBeGreaterThan(18);
    expect(errors).toEqual([]);
  },
);

test('the stars come out, and the hour is kept in the save', { tag: '@long' }, async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await enter(page);
  expect(await sky(page)).toMatchObject({ phase: 'day', weather: 'clear', rain: 0 });
  expect(await drawn(page, 'stars')).toBe(false);
  await outfit(page, {}, 1230);
  await expect.poll(() => drawn(page, 'stars')).toBe(true);
  expect(await sky(page)).toMatchObject({ phase: 'night', daylight: 0 });

  await save(page);
  const left = (await sky(page)).seconds;
  await enter(page);
  const back = await sky(page);
  expect(back.phase).toBe('night');
  expect(back.seconds).toBeGreaterThan(left - 1);
  expect(back.seconds).toBeLessThan(left + 30);
  expect(errors).toEqual([]);
});

test('rain is seen coming, falls, and stays outside', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await enter(page);
  await outfit(page, {}, 486);
  await expect(notices(page)).toContainText(/Rain is coming from the (north|west)/, {
    timeout: 180000,
  });
  const coming = await sky(page);
  expect(coming.rain).toBe(0);
  expect(coming.front).toBeGreaterThan(0);
  expect(await drawn(page, 'rain')).toBe(false);

  await outfit(page, {}, 38.2 * 60);
  await expect.poll(() => drawn(page, 'rain')).toBe(true);
  expect(await sky(page)).toMatchObject({ weather: 'storm' });
  // Two flashes are never close together, and the light always comes before the sound.
  const [flash, thunder] = await page.evaluate(
    () =>
      new Promise<[number, number]>((resolve) => {
        const game = (window as Host).__BTK__;
        let seen = 0;
        const watch = () => {
          if ((game?.sky?.flash ?? 0) > 0.2) seen = game?.clock.elapsed ?? 0;
          requestAnimationFrame(watch);
        };
        watch();
        game?.bus.on('weather:thunder', () => {
          if (seen) resolve([seen, game.clock.elapsed]);
        });
      }),
  );
  expect(thunder - flash).toBeGreaterThan(0.5);

  // Under the sea there is no rain to draw.
  await face(page, [-38, -12, -143], [-44, -13.6, -149]);
  await expect.poll(() => drawn(page, 'rain')).toBe(false);
  expect(errors).toEqual([]);
});

test('a night can be slept through, and a solar array works by day', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await enter(page);
  await outfit(page, { habitats: [home] }, 1100);
  const [x, y, z] = home.origin as [number, number, number];
  // First the suit is rinsed in the airlock, and the shower is off its hook for as long as that is.
  await face(page, [x + 0.1, y + 0.06, z - 4.16], [x + 0.93, y + 1.52, z - 4.16]);
  await expect(prompt(page)).toContainText('Rinse your suit', { timeout: 60000 });
  await page.keyboard.press('e');
  await expect(prompt(page)).toBeHidden();

  const beside: Vec3 = [x - 7, y, z - 3];
  await face(page, beside, [x - 7, y + 0.9, z]);
  await expect(prompt(page)).toContainText('Solar array · no sun', { timeout: 60000 });

  const corners: Vec3[] = [
    [x + 1.8, y + 0.4, z + 1.8],
    [x - 1.8, y + 0.4, z + 1.8],
    [x + 1.8, y + 0.4, z - 1.8],
    [x - 1.8, y + 0.4, z - 1.8],
  ];
  for (const corner of corners) {
    await face(page, [x, y + 0.06, z], corner);
    await pass(page, 0.4);
    if ((await prompt(page).textContent())?.includes('Rest')) break;
  }
  await expect(prompt(page)).toContainText('Rest until first light');
  await page.keyboard.press('e');
  await expect.poll(async () => (await sky(page)).phase, { timeout: 90000 }).toBe('dawn');
  await expect(notices(page)).toContainText('Rested', { timeout: 90000 });
  const morning = await sky(page);
  expect(morning.height).toBeGreaterThan(0.03);
  expect(morning.height).toBeLessThan(0.2);

  await face(page, beside, [x - 7, y + 0.9, z]);
  await expect(prompt(page)).toContainText(/Solar array · making \d/, { timeout: 180000 });
  // Its instruments say the same, and why it is no more than that.
  await page.keyboard.press('e');
  const array = page.getByRole('dialog', { name: 'Solar array' });
  await expect(array).toContainText(/\d charge a minute\s*\d+% efficiency/);
  await expect(array).toContainText(/Sunlight\s*\d+%/);
  await array.getByRole('button', { name: 'Close' }).click();
  await expect(array).toBeHidden();
  expect(errors).toEqual([]);
});
