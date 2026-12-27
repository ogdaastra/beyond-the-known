import { expect, it } from 'vitest';
import type { Vec3 } from '../../src/contracts';
import { stage } from './sea-stage';

const STEP = 1 / 30;

it('hides somebody who dives through it from what goes round them', async () => {
  const play = await stage([0, -20, 0], 300, 60);
  const [hunter] = play.giants.stoops;
  if (!hunter) throw new Error('nobody lives there');
  const [x, y, z] = hunter.home;
  const sea = await stage([x + 14, y - 3, z], 300, 160);
  const one = sea.giants.stoops.find(({ index }) => index === hunter.index);
  if (!one) throw new Error('nobody lives there');
  const { camera, strata } = sea;
  const here = (): Vec3 => camera.position.toArray();
  const cold = strata.next(here(), 'below');
  expect(cold?.much).toBe(1);
  const under = (cold?.y ?? 0) - 6;
  const seen = new Set<string>();
  let lost = Infinity;
  for (let t = 0; t < 70; t += STEP) {
    if (one.temper.mood === 'warning' && lost === Infinity) lost = t;
    // Down at the speed of anybody in a hurry, two seconds after it means it.
    if (t > lost + 2) camera.position.y = Math.max(under, camera.position.y - 2.2 * STEP);
    sea.step(STEP);
    seen.add(one.temper.mood);
    if (camera.position.y === under) expect(one.rover.position[1]).toBeGreaterThan(cold?.y ?? 0);
  }
  expect(seen).toContain('warning');
  expect(seen).not.toContain('striking');
  expect(one.temper.mood).toBe('calm');
}, 40_000);
