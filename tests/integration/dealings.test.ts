import { expect, it } from 'vitest';
import { apart } from '../../src/wildlife/sea';
import { stage } from './sea-stage';

/** Beside one of the herds, and an hour of the day at which it has company. */
const HERD = [590, -10, 102] as const;

it('leads a shoal to a herd on the real bed, and lets it clean one of them', async () => {
  const here = await stage(HERD, 0, 150);
  const { dealings, open } = here;
  here.step(0.05);
  const spot: [number, number, number] = [0, 0, 0];
  const visit = (hour: number) =>
    dealings.bands.find(({ trip }) => {
      if (Math.hypot(trip.home[0] - HERD[0], trip.home[2] - HERD[2]) > 100) return false;
      const { stop, there } = trip.where(hour, false, spot);
      return there && stop?.kind === 'herd';
    });
  let hour = 60;
  while (hour < 800 && !visit(hour)) hour += 5;
  expect(visit(hour)).toBeDefined();

  // Nobody has watched them on their way, and they are there.
  const late = await stage(HERD, hour, 150);
  let cleaned = 0;
  for (let t = 0; t < 40; t += 0.05) {
    late.step(0.05);
    for (const { shoal } of late.dealings.bands) {
      const { host } = shoal;
      if (host && shoal.nearest(host.at, 3) >= 0) cleaned += 0.05;
    }
  }
  expect(cleaned).toBeGreaterThan(5);
  // Nobody swims through the bed for it.
  for (const { shoal } of late.dealings.bands.filter(({ near }) => near))
    for (let i = 0; i < shoal.count; i++) {
      const [x = 0, y = 0, z = 0] = shoal.body.subarray(i * 6, i * 6 + 3);
      expect(y).toBeGreaterThan((late.living.sea.floor(x, z, y + 3) ?? -Infinity) - 0.3);
    }
  const [herd] = open.pastures;
  expect(herd && apart(herd.middle, herd.ground.at)).toBeLessThan(60);
}, 40_000);
