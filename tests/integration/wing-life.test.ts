import { Euler, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Escorted, Vec3 } from '../../src/contracts';
import { Walls } from '../../src/core/walls';
import { hullOver } from '../../src/expedition/manta-model';
import { Escorts, MOST } from '../../src/wildlife/escort';
import { nobody, type Around } from '../../src/wildlife/neighbours';
import type { Sea } from '../../src/wildlife/sea';

const STEP = 1 / 30;

/** Somebody at the controls of a hull in open water, 40 m deep. */
function sail({ grown = 1, bed = -40, y = -10 } = {}) {
  const around: { -readonly [K in keyof Around]: Around[K] } = { ...nobody };
  const visitor = { position: [0, y, 0], velocity: [0, 0, 0], speed: 0, near: true, craft: true };
  const sea = {
    ...{ visitor, around, lamps: [], dark: 0, night: 0, time: 0, still: false },
    ...{ walls: new Walls(), floor: () => bed, stir: () => undefined, halo: () => undefined },
  } as unknown as { -readonly [K in keyof Sea]: Sea[K] };
  const hull: { -readonly [K in keyof Escorted]: Escorted[K] } = {
    ...{ id: 1, position: new Vector3(0, y, 0), turn: new Quaternion() },
    ...{ flown: true, rushed: false, beat: 0, grown, over: hullOver },
  };
  const escorts = new Escorts();
  const at = { yaw: 0, pitch: 0, roll: 0, speed: 0 };
  const eye = (): Vec3 => hull.position.toArray();
  let rushes = 0;
  /** Metres that any of them has come into the hull by, at the worst. */
  let worst = 0;
  const local = (p: Vec3) =>
    new Vector3(...p).sub(hull.position).applyQuaternion(hull.turn.clone().conjugate());
  const go = (seconds: number, each: (t: number) => void = () => undefined, dt = STEP) => {
    for (let t = 0; t < seconds; t += dt) {
      each(t);
      sea.time += dt;
      hull.turn.setFromEuler(new Euler(at.pitch, at.yaw, at.roll, 'YXZ'));
      hull.position.addScaledVector(
        new Vector3(0, 0, -1).applyQuaternion(hull.turn),
        at.speed * dt,
      );
      escorts.update(sea, dt, hull, eye());
      if (escorts.rush) rushes++;
      for (const one of escorts.each) {
        if (one.mood !== 'with') continue;
        const { x, y, z } = local(one.position);
        const skin = hullOver(x, z);
        if (skin) worst = Math.max(worst, Math.min(y - skin[0], skin[1] - y));
      }
    }
  };
  const off = () =>
    escorts.each
      .filter(({ mood }) => mood === 'with')
      .map(({ position }) => local(position).length());
  return {
    ...{ escorts, hull, sea, around, at, go, off, local },
    get rushes() {
      return rushes;
    },
    get worst() {
      return worst;
    },
  };
}

describe('small company under the wings', () => {
  it('finds a hull that goes along calmly, and more of it a hull that has been about for long', () => {
    const fresh = sail({ grown: 0.001 });
    const old = sail();
    for (const one of [fresh, old]) {
      one.at.speed = 7;
      one.go(8);
      expect(one.escorts.along).toBe(0);
      one.go(70);
    }
    expect(fresh.escorts.along).toBe(3);
    expect(old.escorts.along).toBe(MOST);
  });

  it('keeps up at cruise, round a turn and on a swell, and stays out of the hull', () => {
    const one = sail({ y: -60, bed: -120 });
    one.at.speed = 7;
    one.go(70);
    one.go(24, (t) => {
      one.at.yaw += Math.sin(t * 0.8) * 1.2 * STEP;
      one.at.pitch = 0.5 * Math.sin(t * 0.5);
      // A swell comes up as quickly as the real one does.
      const to = t % 12 < 2.5 ? 15 : 7;
      one.at.speed += (to - one.at.speed) * (1 - Math.exp(-3 * STEP));
      one.hull.beat = t % 12 > 10.3 ? 1 : 0;
    });
    expect(one.escorts.along).toBe(MOST);
    expect(one.rushes).toBe(0);
    expect(Math.max(...one.off())).toBeLessThan(5);
    expect(one.worst).toBeLessThan(0.12);
  });

  it('goes round to what is under a hull that stays on its back, but not for a mere roll', () => {
    const one = sail({ y: -60, bed: -120 });
    one.at.speed = 7;
    one.go(70);
    const under = () =>
      one.escorts.each.filter(
        ({ mood, position }) => mood === 'with' && position[1] < one.hull.position.y,
      ).length;
    expect(under()).toBeGreaterThan(MOST - 4);
    // Right over in two and a half seconds.
    one.go(2.5, () => (one.at.roll += 2.5 * STEP));
    one.at.roll = 0;
    one.go(1);
    expect(under()).toBeGreaterThan(MOST - 5);
    one.go(1.3, () => (one.at.roll += 2.5 * STEP));
    one.at.roll = Math.PI;
    one.go(9);
    expect(under()).toBeGreaterThan(MOST - 5);
    expect(one.escorts.along).toBe(MOST);
    one.at.roll = 0;
    one.go(6);
    expect(under()).toBeGreaterThan(MOST - 5);
    expect(one.rushes).toBe(0);
  });

  it('scatters at full speed, and comes back once it is calm', () => {
    const one = sail();
    one.at.speed = 7;
    one.go(70);
    one.hull.rushed = true;
    one.go(3, () => {
      one.at.speed = Math.min(11, one.at.speed + 4 * STEP);
    });
    expect(one.escorts.along).toBe(0);
    expect(one.rushes).toBe(1);
    one.hull.rushed = false;
    one.at.speed = 5;
    one.go(6);
    expect(one.escorts.along).toBe(0);
    one.go(60);
    expect(one.escorts.along).toBe(MOST);
  });

  it('scatters from whatever hunts, and not back under it for as long as that is about', () => {
    const one = sail();
    one.at.speed = 0;
    one.go(70);
    one.around.hunters = [{ position: [6, -10, 0], reach: 8 }];
    one.go(20);
    expect(one.escorts.along).toBe(0);
    one.around.hunters = [];
    one.go(60);
    expect(one.escorts.along).toBe(MOST);
  });

  it('leaves for a storm near the surface, and never minds one further down', () => {
    const high = sail({ y: -6 });
    const deep = sail({ y: -60, bed: -90 });
    for (const one of [high, deep]) {
      one.go(70);
      one.around.omen = 1;
      one.go(15);
    }
    expect(high.escorts.along).toBe(0);
    expect(deep.escorts.along).toBe(MOST);
  });

  it('goes over the wings where the bed is right under them, and is never in the bed', () => {
    const one = sail({ bed: -10.95 });
    one.go(70);
    expect(one.escorts.along).toBe(MOST);
    for (const { position } of one.escorts.each) expect(position[1]).toBeGreaterThan(-10.95);
    expect(one.worst).toBeLessThan(0.12);
  });

  it('stays in the water while the hull leaps out of it', () => {
    const one = sail({ y: -2.5 });
    one.at.speed = 7;
    one.go(70);
    one.at.pitch = 0.7;
    one.go(0.7);
    one.at.pitch = -0.6;
    one.go(0.7, () => {
      for (const { position } of one.escorts.each) expect(position[1]).toBeLessThan(-0.3);
    });
    one.at.pitch = 0;
    one.go(5);
    expect(one.escorts.along).toBe(MOST);
  });

  it('is there already under one that was left somewhere, and not at all on a beach', () => {
    const one = sail();
    one.hull.flown = false;
    one.escorts.update(one.sea, STEP, one.hull, [40, -10, 0]);
    expect(one.escorts.along).toBe(MOST);
    const ashore = sail({ bed: -0.4, y: -0.2 });
    ashore.go(60);
    expect(ashore.escorts.along).toBe(0);
  });
});
