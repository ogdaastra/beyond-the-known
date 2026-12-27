import { expect, it } from 'vitest';
import { LEANS } from './head-motion';
import { SeaLegs, type Footing } from './sea-legs';

const DT = 1 / 30;
const ashore: Footing = {
  ...{ dt: DT, afloat: 0, wave: null, stands: true, pace: 0, walled: false, held: 0 },
};

function spend(legs: SeaLegs, seconds: number, how: Partial<Footing> = {}, storm = 0) {
  const seen = { most: 0, fastest: 0, turns: 0 };
  let [last, side] = [legs.sway.aside, 0];
  for (let t = 0; t < seconds; t += DT) {
    const wave = storm
      ? { rise: storm * Math.sin(1.15 * t), rate: storm * 1.15 * Math.cos(1.15 * t) }
      : null;
    legs.update({ ...ashore, wave, ...how });
    const { aside } = legs.sway;
    seen.most = Math.max(seen.most, Math.abs(aside));
    seen.fastest = Math.max(seen.fastest, Math.abs(aside - last) / DT);
    if (side && Math.sign(aside) !== side) seen.turns++;
    side = Math.sign(aside);
    last = aside;
  }
  return seen;
}
const swum = (seconds: number, storm = 0) => {
  const legs = new SeaLegs();
  spend(legs, seconds, { afloat: 1, stands: false }, storm);
  return legs;
};

it('leaves land alone after a short swim', () => {
  expect(spend(swum(60), 30).most).toBe(0);
});

it('sways land after a long one, and wears off within about a minute', () => {
  const legs = swum(8 * 60);
  // Nothing of it is felt while the sea still has them.
  expect(Math.abs(legs.sway.aside)).toBe(0);
  expect(spend(legs, 25).most).toBeGreaterThan(0.3);
  spend(legs, 50);
  expect(spend(legs, 60).most).toBeLessThan(0.01);
  expect(legs.used).toBe(0);
});

it('has learnt how the sea went that they were in', () => {
  const [quiet, wild] = [spend(swum(500), 35), spend(swum(500, 1.4), 35)];
  expect(wild.turns).toBeGreaterThan(quiet.turns);
  expect(wild.most).toBeGreaterThan(quiet.most);
});

it('is weaker on a walk, and nearly gone with a hand on a wall', () => {
  const [still, walk, held] = [{}, { pace: 1 }, { held: 1 }].map(
    (how) => spend(swum(500), 25, how).most,
  );
  expect(walk).toBeLessThan(0.6 * (still ?? 0));
  expect(held).toBeLessThan(0.3 * (still ?? 0));
});

it('never leans them as far or as fast as what makes people ill', () => {
  // Rolling by 5 degrees four seconds long does, after a while. This stays far below that.
  const { most, fastest } = spend(swum(3000, 2), 80, { walled: true });
  const degrees = (LEANS * 180) / Math.PI;
  expect(most * degrees).toBeLessThan(1);
  expect(fastest * degrees).toBeLessThan(1);
});
