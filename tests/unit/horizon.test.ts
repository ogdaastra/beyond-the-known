import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../../src/contracts';
import { Anchorages } from '../../src/expedition/anchorages';
import { Horizon, type Helm, type Sea, type VoyageTraits } from '../../src/expedition/horizon';
import { Course, towards } from '../../src/expedition/horizon-course';

const DEGREES = 180 / Math.PI;
const LENGTH = 38;
/** Metres a second over what her fenders take in a touch that nobody would call a knock. */
const blow = (ship: Horizon) => Math.max(0, ship.knock - 2.2);
const traits: VoyageTraits = { depth: 300, speed: 9, drain: 0.5, noise: 1 };
const on = { drive: true, pumps: true, sound: true, aboard: true };
const helm = (forward: number, right = 0, rise = 0, rest: Partial<Helm> = {}): Helm => ({
  ...{ forward, right, rise, fast: false, quiet: false },
  ...rest,
});

/** A flat face of rock: a point on it, and which way it looks. */
type Face = readonly [at: Vec3, out: Vec3];
const bed = (deep: number): Face => [
  [0, -deep, 0],
  [0, 1, 0],
];
const wall = (z: number): Face => [
  [0, 0, z],
  [0, 0, 1],
];
/** A sea with nothing in it but such faces, and an end to its chart. */
const sea = (faces: readonly Face[] = [], end = Infinity): Sea => ({
  ray(from, way, metres) {
    let hit: ReturnType<Sea['ray']> = null;
    for (const [at, out] of faces) {
      const facing = way[0] * out[0] + way[1] * out[1] + way[2] * out[2];
      if (facing >= 0) continue;
      const off =
        (at[0] - from[0]) * out[0] + (at[1] - from[1]) * out[1] + (at[2] - from[2]) * out[2];
      const distance = off / facing;
      if (distance < 0 || distance > (hit?.distance ?? metres)) continue;
      hit = {
        point: [
          from[0] + way[0] * distance,
          from[1] + way[1] * distance,
          from[2] + way[2] * distance,
        ],
        normal: out,
        distance,
      };
    }
    return hit;
  },
  charted: (x, z) => Math.max(Math.abs(x), Math.abs(z)) < end,
});

function afloat(waters: Sea = sea(), at: Vec3 = [0, 0, 0], heading = 0): Horizon {
  const ship = new Horizon(waters);
  ship.swell = 0;
  ship.place({ position: at, turn: [0, Math.sin(heading / 2), 0, Math.cos(heading / 2)] });
  return ship;
}
/** Holds the wheel like this for a while. Returns the charge it used. */
function run(
  ship: Horizon,
  seconds: number,
  how: Helm | null,
  works = on,
  each: () => void = () => {},
): number {
  let used = 0;
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    used += ship.step(1 / 60, how, traits, works);
    each();
  }
  return used;
}
/** Seconds of this until something is so. */
function until(ship: Horizon, how: Helm | null, done: () => boolean): number {
  for (let i = 1; i < 60 * 200; i++) {
    ship.step(1 / 60, how, traits, on);
    if (done()) return i / 60;
  }
  throw new Error('It never came to that');
}

describe('the way the Horizon moves', () => {
  it('answers at once, and gathers way slowly', () => {
    const ship = afloat();
    run(ship, 0.2, helm(1, 1));
    expect(ship.rudder).toBeGreaterThan(0.25);
    expect(Math.max(...ship.screws)).toBeGreaterThan(0.05);
    expect(Math.abs(ship.pace)).toBeLessThan(0.2);
    run(ship, 9.8, helm(1));
    expect(ship.pace).toBeGreaterThan(5);
    expect(ship.pace).toBeLessThan(7);
    run(ship, 40, helm(1));
    expect(ship.pace).toBeCloseTo(9, 0);
    run(ship, 40, helm(1, 0, 0, { fast: true }));
    expect(ship.pace).toBeCloseTo(9 * 1.35, 0);
  });

  it('carries her way for four lengths, and stops in one and a half with the screws astern', () => {
    const coasting = afloat();
    run(coasting, 60, helm(1));
    let z = coasting.position.z;
    until(coasting, null, () => coasting.pace < 0.3);
    expect((z - coasting.position.z) / LENGTH).toBeGreaterThan(3.2);
    expect((z - coasting.position.z) / LENGTH).toBeLessThan(4.6);

    const stopping = afloat();
    run(stopping, 60, helm(1));
    z = stopping.position.z;
    until(stopping, helm(-1), () => stopping.pace <= 0);
    expect((z - stopping.position.z) / LENGTH).toBeGreaterThan(1.1);
    expect((z - stopping.position.z) / LENGTH).toBeLessThan(1.8);
  });

  it('turns the way she is asked, leaning out of it, and on her thrusters when she lies still', () => {
    const ship = afloat();
    run(ship, 40, helm(0.5));
    run(ship, 15, helm(0.5, 1));
    // Starboard is towards +X, and a heading grows to port.
    expect(ship.spin.y).toBeLessThan(0);
    expect(ship.speed / -ship.spin.y).toBeLessThan(60);
    expect(ship.heel).toBeGreaterThan(0.005);
    expect(ship.heel * DEGREES).toBeLessThan(8);

    const still = afloat();
    run(still, 20, helm(0, -1));
    expect(still.heading * DEGREES).toBeGreaterThan(60);
    expect(still.position.length()).toBeLessThan(1);
    expect(still.thrust[0]).toBeLessThan(-0.9);
    expect(still.thrust[1]).toBeGreaterThan(0.9);
    // Astern the bow still goes where it is asked to.
    run(still, 40, helm(-1));
    const before = still.heading;
    run(still, 5, helm(-1, 1));
    expect(still.pace).toBeLessThan(-2);
    expect(still.heading).toBeLessThan(before);
  });

  it('works a little in a swell, and lies still in the deep', () => {
    const most = (deep: number) => {
      const ship = afloat(sea(), [0, -deep, 0], 1);
      ship.swell = 1;
      let tip = 0;
      run(ship, 180, helm(0), on, () => {
        tip = Math.max(tip, Math.abs(ship.pitch), Math.abs(ship.heel));
      });
      return tip * DEGREES;
    };
    expect(most(0)).toBeGreaterThan(0.5);
    expect(most(0)).toBeLessThan(3);
    expect(most(30)).toBeLessThan(0.2);
  });

  it('goes down by the bow, holds her depth, and breaks out when she comes up fast', () => {
    const ship = afloat();
    run(ship, 30, helm(1));
    run(ship, 3, helm(1, 0, -1));
    expect(ship.venting).toBeGreaterThan(0.5);
    expect(ship.pitch).toBeLessThan(-0.03);
    run(ship, 17, helm(1, 0, -1));
    expect(ship.depth).toBeGreaterThan(25);
    expect(ship.pitch * DEGREES).toBeGreaterThan(-20);

    run(ship, 25, null);
    const { y } = ship.position;
    const used = run(ship, 60, null);
    expect(Math.abs(ship.position.y - y)).toBeLessThan(0.6);
    expect(Math.abs(ship.pitch)).toBeLessThan(0.02);
    expect(used).toBeLessThan(1);

    run(ship, 10, helm(1, 0, 0, { fast: true }));
    let [bow, middle] = [-Infinity, -Infinity];
    run(ship, 60, helm(1, 0, 1, { fast: true }), on, () => {
      middle = Math.max(middle, ship.position.y);
      bow = Math.max(bow, ship.position.y + 17 * Math.sin(ship.pitch));
    });
    expect(bow).toBeGreaterThan(2);
    expect(middle).toBeLessThan(0.8);
    expect(ship.depth).toBe(0);
    expect(Math.abs(ship.position.y)).toBeLessThan(0.3);
  });

  it('comes up on the emergency air with nothing working, and for nothing', () => {
    const ship = afloat(sea(), [0, -45, 0]);
    const dead = { ...on, drive: false, pumps: false };
    run(ship, 5, helm(1, 1, -1), dead);
    expect(ship.position.y).toBeGreaterThan(-46);
    ship.emergency();
    expect(run(ship, 25, null, dead)).toBe(0);
    expect(ship.depth).toBe(0);
    expect(ship.blown).toBe(false);

    const holed = afloat(sea(), [0, -20, 0]);
    run(holed, 30, helm(1, 0, -1), { ...on, sound: false });
    expect(holed.depth).toBe(0);
    expect(holed.pace).toBeLessThan(4);
  });

  it('is only nudged at a walking pace, and rings from a real blow, and always gets away', () => {
    const meet = (how: Helm, seconds: number) => {
      const ship = afloat(sea([wall(-160)]));
      let [harm, nearest, knock] = [0, Infinity, 0];
      run(ship, seconds, how, on, () => {
        harm += blow(ship);
        if (ship.knock > knock) {
          knock = ship.knock;
        }
        nearest = Math.min(nearest, ship.position.z - 17.3 * Math.cos(ship.heading) + 160);
      });
      // Her fenders give by half a metre or so, and no more.
      expect(nearest).toBeGreaterThan(-1.2);
      const { z } = ship.position;
      run(ship, 25, helm(-1));
      expect(ship.position.z).toBeGreaterThan(z);
      run(ship, 15, helm(-1, 1));
      expect(ship.speed).toBeGreaterThan(1);
      return harm;
    };
    expect(meet(helm(0.2), 110)).toBe(0);
    const full = meet(helm(1), 40);
    const fast = meet(helm(1, 0, 0, { fast: true }), 40);
    expect(full).toBeGreaterThan(0.03);
    expect(fast).toBeGreaterThan(full);
  });

  it('sets down gently on the bed and comes off it again', () => {
    const ship = afloat(sea([bed(30)]));
    let harm = 0;
    run(ship, 60, helm(0, 0, -1), on, () => (harm += blow(ship)));
    expect(harm).toBe(0);
    expect(ship.clearance).toBeLessThan(0.6);
    expect(ship.position.y).toBeGreaterThan(-26.4);
    expect(Math.abs(ship.pitch)).toBeLessThan(0.05);
    run(ship, 40, helm(0, 0, 1));
    expect(ship.depth).toBe(0);
  });

  it('lies to her anchor, is held by it, and hauls it home', () => {
    expect(afloat(sea([bed(80)])).drop()).toBe(false);
    const ship = afloat(sea([bed(14)]));
    expect(ship.drop()).toBe(true);
    expect(ship.drop()).toBe(false);
    run(ship, 3, null);
    expect(ship.anchor?.set).toBe(false);
    run(ship, 15, null);
    expect(ship.anchor?.set).toBe(true);
    expect(ship.anchor?.at[1]).toBeCloseTo(-14, 1);
    run(ship, 120, null);
    expect(ship.position.length()).toBeLessThan(8);

    // It comes with her when she is put back.
    const again = new Horizon(sea([bed(14)]));
    again.place(ship.capture());
    expect(again.anchor).toMatchObject({ at: ship.anchor?.at, set: true });
    expect(again.position.distanceTo(ship.position)).toBe(0);

    run(ship, 60, helm(1));
    expect(ship.position.length()).toBeLessThan(45);
    ship.weigh();
    const seconds = until(ship, null, () => ship.anchor === null);
    expect(seconds).toBeGreaterThan(2);
    expect(seconds).toBeLessThan(12);
  });

  it('keeps her place while she has charge, drifts without, and sleeps when she is alone', () => {
    const ship = afloat();
    run(ship, 5, null);
    ship.velocity.set(0.5, 0, 0);
    run(ship, 200, null);
    expect(ship.position.length()).toBeLessThan(1);

    const adrift = afloat();
    run(adrift, 300, null, { ...on, drive: false });
    expect(adrift.position.length()).toBeGreaterThan(1);
    expect(adrift.position.length()).toBeLessThan(40);

    run(ship, 20, null, { ...on, aboard: false });
    expect(ship.asleep).toBe(true);
    const at = ship.position.clone();
    expect(run(ship, 60, null, { ...on, aboard: false })).toBe(0);
    expect(ship.position.distanceTo(at)).toBe(0);
    run(ship, 5, helm(1));
    expect(ship.asleep).toBe(false);
    expect(ship.pace).toBeGreaterThan(1);
  });

  it('is turned back at the end of the chart', () => {
    for (const heading of [0, 0.6, Math.PI / 4]) {
      const ship = afloat(sea([], 200), [0, 0, 0], heading);
      let [furthest, edge, after] = [0, false, 0];
      run(ship, 120, helm(1, 0, 0, { fast: true }), on, () => {
        furthest = Math.max(furthest, Math.abs(ship.position.x), Math.abs(ship.position.z));
        edge ||= ship.halt === 'edge';
        if (edge && !ship.halt) after = Math.max(after, ship.pace);
      });
      expect(furthest).toBeLessThan(190);
      expect(edge).toBe(true);
      // She has come about, and gone on her way again.
      expect(after).toBeGreaterThan(5);
    }
  });

  it('never jerks in open water, and does the same thing twice', () => {
    const drive = () => {
      const ship = afloat();
      ship.swell = 1;
      let [seed, jerk] = [12, 0];
      const some = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
      const [speed, change] = [ship.velocity.clone(), ship.velocity.clone()];
      const now = speed.clone();
      for (let hand = 0; hand < 60; hand++) {
        const how = helm(
          ...([some(), some(), some()].map((x) => Math.round(x * 3 - 1.5)) as Three),
          {
            fast: some() < 0.3,
          },
        );
        run(ship, 0.2 + 3 * some(), how, on, () => {
          now.copy(ship.velocity).sub(speed).multiplyScalar(60);
          jerk = Math.max(jerk, now.distanceTo(change));
          change.copy(now);
          speed.copy(ship.velocity);
        });
      }
      return { ship, jerk };
    };
    const [one, two] = [drive(), drive()];
    // Metres per second squared from one step to the next.
    expect(one.jerk).toBeLessThan(0.12);
    expect(one.ship.position.toArray()).toEqual(two.ship.position.toArray());
    expect(one.ship.turn.toArray()).toEqual(two.ship.turn.toArray());
    expect(one.ship.position.toArray().every(Number.isFinite)).toBe(true);
  });
});
type Three = [number, number, number];

describe('a course that she keeps by herself', () => {
  const follow = (ship: Horizon, course: Course, seconds: number) => {
    let harm = 0;
    for (let i = 0; i < seconds * 60 && !course.ending; i++) {
      ship.step(1 / 60, course.steer(ship, 1, traits.speed, 1 / 60), traits, on);
      harm += blow(ship);
    }
    return harm;
  };

  it('comes round to the heading, goes down to the depth, and stays there', () => {
    const waters = sea();
    const ship = afloat(waters);
    const heading = towards([0, 0, 0], [100, 0, -100]);
    const course = new Course(heading, 40, waters);
    follow(ship, course, 90);
    expect(course.ending).toBeNull();
    expect(ship.heading).toBeCloseTo(heading, 1);
    expect(Math.abs(ship.depth - 40)).toBeLessThan(2.5);
    expect(ship.pace).toBeGreaterThan(8);
  });

  it('gives up before land that bars the way, and before the end of the chart', () => {
    const barred = sea([wall(-220)]);
    const ship = afloat(barred);
    const course = new Course(0, 0, barred);
    expect(follow(ship, course, 120)).toBe(0);
    expect(course.ending).toBe('land');
    expect(ship.position.z).toBeGreaterThan(-203);
    expect(ship.pace).toBeLessThan(1);

    const small = sea([], 200);
    const other = afloat(small);
    const last = new Course(0, 0, small);
    follow(other, last, 120);
    expect(last.ending).toBe('edge');
  });
});

describe('the chart of her waters', () => {
  /** Ten metres of sea, with a wall across it from north to south that has one gap, and a pond. */
  const land = (gap: number) => (x: number, z: number) => {
    if (Math.hypot(x - 300, z - 200) < 60) return 5;
    if (Math.abs(x) < 20 && Math.abs(z) > gap / 2) return 5;
    return x < 0 ? -10 : -40;
  };
  const drawn = (heightAt: (x: number, z: number) => number | null) => {
    const chart = new Anchorages(heightAt);
    let calls = 1;
    while (!chart.survey()) calls++;
    expect(calls).toBeLessThan(40);
    return chart;
  };

  it('tells what she can run on, dive in and get to', () => {
    const [open, shut] = [drawn(land(40)), drawn(land(8))];
    expect(open.water(-200, 0)).toBe('shoal');
    expect(open.water(200, 0)).toBe('deep');
    expect(open.water(300, 200)).toBe('shut');
    expect(open.water(900, 0)).toBeNull();
    expect(open.joined([-200, 0, 0], [200, 0, 0])).toBe(true);
    expect(shut.joined([-200, 0, 0], [200, 0, 0])).toBe(false);
    expect(open.fits(0, 0, Math.PI / 2)).toBe(true);
    expect(open.fits(0, 0, 0)).toBe(false);
    expect(shut.fits(0, 0, Math.PI / 2)).toBe(false);
  });

  it('finds the nearest place to lie, clear of the shore', () => {
    const chart = drawn(land(40));
    const place = chart.nearest(300, 200);
    if (!place) throw new Error('Nowhere to lie');
    const [x, , z] = place.at;
    const off = Math.hypot(x - 300, z - 200);
    expect(off).toBeGreaterThan(60 + 19);
    expect(off).toBeLessThan(60 + 40);
    expect(chart.fits(x, z, place.heading)).toBe(true);
    // The whole chart is land but for a pond that she could not turn in.
    const pond = drawn((px, pz) => (Math.hypot(px, pz) < 14 ? -20 : 3));
    expect(pond.nearest(0, 0)).toBeNull();
  });

  it('fills in as the land is loaded', () => {
    let loaded = 0;
    const chart = drawn((x) => (x < loaded ? -20 : null));
    expect(chart.water(-100, 0)).toBe('deep');
    expect(chart.water(100, 0)).toBeNull();
    const { version } = chart;
    loaded = 512;
    while (!chart.survey());
    expect(chart.water(100, 0)).toBe('deep');
    expect(chart.version).toBeGreaterThan(version);
  });
});
