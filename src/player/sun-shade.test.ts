import { Quaternion, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { covers, SunShade } from './sun-shade';

const DT = 1 / 60;

/** Somebody with the sun before them, `glare` strong. */
function dazzled() {
  const shade = new SunShade();
  const who = { dt: DT, now: 0, glare: 1, sun: new Vector3(0, 0, -1), free: true, stays: true };
  const seen = { fastest: 0, winced: [] as number[] };
  const [at, before] = [new Vector3(), new Vector3()];
  return {
    shade,
    who,
    seen,
    run: (seconds: number) => {
      for (let i = 0; i < Math.round(seconds / DT); i++) {
        who.now += DT;
        if (shade.update(who)) seen.winced.push(who.now);
        // Seen from where an idle hand hangs.
        at.set(-0.28, -0.32, -0.45).lerp(new Vector3(...shade.pose.slice(0, 3)), shade.amount);
        if (before.lengthSq()) seen.fastest = Math.max(seen.fastest, at.distanceTo(before) / DT);
        before.copy(at);
      }
    },
  };
}

const blocked = ({ pose }: SunShade, sun: Vector3) =>
  covers(new Vector3(...pose.slice(0, 3)), new Quaternion(...pose.slice(3, 7)), sun);

it('bears the sun for a while, then winces and holds a hand before it for as long as they look', () => {
  const { shade, seen, run } = dazzled();
  run(3.8);
  expect(shade.amount).toBe(0);
  run(2.8);
  expect(seen.winced).toHaveLength(1);
  expect(shade.amount).toBe(1);
  expect(seen.fastest).toBeGreaterThan(0.5);
  expect(seen.fastest).toBeLessThan(2.4);
  run(60);
  expect(shade.held).toBe(true);
  expect(seen.winced).toHaveLength(1);
});

it.each([
  [0, 0],
  [-18, 6],
  [18, 6],
  [0, 20],
  [12, -12],
])('really has the hand between the eyes and a sun at %i, %i degrees', (across, up) => {
  const { shade, who, run } = dazzled();
  const [x, y] = [Math.tan((across * Math.PI) / 180), Math.tan((up * Math.PI) / 180)];
  who.sun.set(x, y, -1).normalize();
  run(8);
  expect(blocked(shade, who.sun)).toBe(1);
  // Light comes past it as soon as they look a little aside, until the arm has caught up.
  who.sun.set(x + 0.25, y, -1).normalize();
  expect(blocked(shade, who.sun)).toBe(0);
  run(1);
  expect(blocked(shade, who.sun)).toBe(1);
});

it('lowers the hand once they look away, and leaves it down for a good while', () => {
  const { shade, who, seen, run } = dazzled();
  run(8);
  who.glare = 0;
  run(0.4);
  expect(shade.held).toBe(true);
  run(1.8);
  expect(shade.amount).toBe(0);
  who.glare = 1;
  run(18);
  expect(shade.amount).toBe(0);
  run(8);
  expect(shade.amount).toBe(1);
  expect(seen.winced).toHaveLength(2);
});

it('never minds a short look, however often', () => {
  const { shade, who, seen, run } = dazzled();
  for (let i = 0; i < 12; i++) {
    who.glare = 1;
    run(2.5);
    who.glare = 0;
    run(1.5);
  }
  expect(seen.winced).toHaveLength(0);
  expect(shade.amount).toBe(0);
});

it('only winces while their hand has something else to do, and lets go when it is needed', () => {
  const { shade, who, seen, run } = dazzled();
  who.free = false;
  run(30);
  expect(seen.winced).toHaveLength(1);
  expect(shade.amount).toBe(0);
  who.free = true;
  run(40);
  expect(shade.amount).toBe(1);
  who.stays = false;
  run(1.5);
  expect(shade.amount).toBe(0);
});
