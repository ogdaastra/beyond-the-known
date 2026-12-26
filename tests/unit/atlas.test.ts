import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../../src/contracts';
import { Atlas, FRAME, type Pilot, type WalkerTraits } from '../../src/expedition/atlas';
import type { Strike, Terrain } from '../../src/expedition/strider';

const traits: WalkerTraits = { depth: 340, speed: 3.4, drain: 0.32, noise: 1, wear: 1, grip: 1 };
const on = { powered: true, sound: true };
const flat = { powered: false, sound: true };
const nobody: Pilot = {
  ...{ forward: 0, right: 0, rise: false, drop: false, fast: false, quiet: false },
  ...{ yaw: 0, pitch: 0, work: null, grasp: null },
};
const pilot = (asks: Partial<Pilot> = {}): Pilot => ({ ...nobody, ...asks });

/** A solid is what lies behind all of its planes. Each is the way it looks, and how far out it is. */
type Solid = readonly (readonly [x: number, y: number, z: number, far: number])[];
const box = (west: number, east: number, low: number, high: number, north: number, south: number) =>
  [
    [1, 0, 0, east],
    [-1, 0, 0, -west],
    [0, 1, 0, high],
    [0, -1, 0, -low],
    [0, 0, 1, south],
    [0, 0, -1, -north],
  ] as Solid;
/** Ground that goes up to the north from the line z = 0. */
const hill = (degrees: number): Solid => {
  const angle = (degrees * Math.PI) / 180;
  return [
    [0, Math.cos(angle), Math.sin(angle), 0],
    [0, 0, 1, 0],
    [0, 0, -1, 80],
    [1, 0, 0, 20],
    [-1, 0, 0, 20],
  ];
};
const floor = box(-300, 300, -20, 0, -300, 300);

function land(solids: readonly Solid[], sea = -Infinity, end = 250): Terrain {
  return {
    ray(from, way, metres): Strike | null {
      let [distance, normal] = [metres, null as Vec3 | null];
      for (const planes of solids) {
        let [enter, leave] = [-Infinity, Infinity];
        let face: Vec3 = [0, 1, 0];
        for (const [x, y, z, far] of planes) {
          const speed = x * way[0] + y * way[1] + z * way[2];
          const gap = far - (x * from[0] + y * from[1] + z * from[2]);
          if (Math.abs(speed) < 1e-9) {
            if (gap < 0) leave = -Infinity;
          } else if (speed > 0) leave = Math.min(leave, gap / speed);
          else if (gap / speed > enter) [enter, face] = [gap / speed, [x, y, z]];
        }
        if (enter >= 0 && enter <= leave && enter <= distance) [distance, normal] = [enter, face];
      }
      const [x, y, z] = from.map((at, i) => at + (way[i] ?? 0) * distance) as [
        number,
        number,
        number,
      ];
      return normal && { point: [x, y, z], normal, distance };
    },
    footing: () => ({ kind: 'rock', damp: 0 }),
    water: (_x, y) => Math.max(0, sea - y),
    charted: (x, z) => Math.hypot(x, z) < end,
  };
}

/** Set down somewhere, and on its feet if there is something to stand on. */
function boarded(terrain: Terrain, at: Vec3 = [0, 0, 0], yaw = 0): Atlas {
  const suit = new Atlas(terrain);
  suit.place({ position: at, turn: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)] });
  if (suit.mode === 'kneel') run(suit, 3, pilot({ yaw }));
  return suit;
}
interface Log {
  used: number;
  /** The most that any foot moved while it was planted, in metres. */
  slid: number;
  harm: number;
  /** The fastest that it went up and down, and the furthest up it came. */
  up: number;
  down: number;
  high: number;
  both: number;
  modes: Set<string>;
}
/** Runs it for some seconds, or until something is so. */
function run(
  suit: Atlas,
  seconds: number,
  how: Pilot | null | ((t: number) => Pilot | null),
  state = on,
  until: () => boolean = () => false,
): Log {
  const log: Log = {
    used: 0,
    slid: 0,
    harm: 0,
    up: 0,
    down: 0,
    high: -Infinity,
    both: 0,
    modes: new Set(),
  };
  const held = [new Vector3(), new Vector3()];
  for (let i = 0; i < seconds * 60 && !until(); i++) {
    const planted = suit.legs.map(({ down, at }, k) => {
      held[k]?.copy(at);
      return down;
    });
    log.used += suit.step(1 / 60, typeof how === 'function' ? how(i / 60) : how, traits, state);
    for (const [k, { down, at }] of suit.legs.entries()) {
      // It may be lifted and come down again in the same step, and that is no slide.
      const fresh = suit.footfalls.some((fall) => at.distanceTo(new Vector3(...fall.at)) < 1e-6);
      const was = held[k];
      if (planted[k] && down && !fresh && was) log.slid = Math.max(log.slid, at.distanceTo(was));
    }
    log.harm += suit.harm;
    log.up = Math.max(log.up, suit.velocity.y);
    log.down = Math.min(log.down, suit.velocity.y);
    log.high = Math.max(log.high, suit.position.y);
    if (suit.legs.every(({ down }) => !down)) log.both++;
    log.modes.add(suit.mode);
  }
  return log;
}
const numbers = (suit: Atlas): number[] =>
  [suit.position, suit.velocity, suit.hip, suit.eye(new Vector3())]
    .concat([...suit.legs, ...suit.arms].flatMap(({ at, normal, along }) => [at, normal, along]))
    .flatMap((v) => v.toArray())
    .concat(suit.turn.toArray(), suit.pelvis.toArray(), suit.load, suit.noise, suit.heading);

describe('the Atlas on its feet', () => {
  it('walks at a steady pace without a foot ever sliding, and stops', () => {
    const suit = boarded(land([floor]));
    run(suit, 3, pilot({ forward: 1 }));
    const from = suit.position.z;
    const walk = run(suit, 6, pilot({ forward: 1 }));
    expect((from - suit.position.z) / 6).toBeGreaterThan(3);
    expect((from - suit.position.z) / 6).toBeLessThan(3.8);
    expect(walk.slid).toBe(0);
    expect(walk.both).toBe(0);
    expect(walk.modes).toEqual(new Set(['walk']));
    expect(suit.position.y).toBeLessThan(0.25);
    expect(suit.position.y).toBeGreaterThan(-0.4);
    const stop = run(suit, 2.5, pilot());
    expect(suit.speed).toBeLessThan(0.05);
    expect(suit.mode).toBe('stand');
    expect(stop.slid).toBe(0);
    // Standing costs next to nothing.
    expect(run(suit, 5, pilot()).used).toBeLessThan(walk.used / 20);
  });

  it('answers a key at once, and is slow to get going', () => {
    const suit = boarded(land([floor]));
    run(suit, 0.12, pilot({ forward: 1 }));
    expect(suit.legs.some(({ down }) => !down)).toBe(true);
    expect(suit.speed).toBeLessThan(1);
    run(suit, 0.3, pilot({ forward: 1 }));
    expect(suit.speed).toBeLessThan(3);
  });

  it('has a moment off the ground when it runs, and does not run on a flat cell', () => {
    const suit = boarded(land([floor]));
    run(suit, 4, pilot({ forward: 1, fast: true }));
    const from = suit.position.z;
    const ran = run(suit, 4, pilot({ forward: 1, fast: true }));
    expect((from - suit.position.z) / 4).toBeGreaterThan(4.7);
    expect(ran.both).toBeGreaterThan(10);
    expect(ran.slid).toBe(0);
    run(suit, 3, pilot({ forward: 1, fast: true }), flat);
    expect(suit.speed).toBeGreaterThan(0.7);
    expect(suit.speed).toBeLessThan(1.6);
  });

  it('turns on the spot, with its feet coming round after it', () => {
    const suit = boarded(land([floor]));
    const turned = run(suit, 4, pilot({ yaw: 2 }));
    expect(suit.heading).toBeCloseTo(2, 1);
    for (const { yaw } of suit.legs) expect(Math.abs(yaw - 2)).toBeLessThan(0.45);
    expect(Math.hypot(suit.position.x, suit.position.z)).toBeLessThan(0.6);
    expect(turned.slid).toBe(0);
  });

  it('steps up a metre and down again, and walks up a slope', () => {
    const suit = boarded(land([floor, box(-10, 10, 0, 1, -12, -5)]));
    const over = run(suit, 7, pilot({ forward: 1 }));
    expect(suit.position.z).toBeLessThan(-14);
    expect(over.high).toBeGreaterThan(0.85);
    expect(over.modes).toEqual(new Set(['stand', 'walk']));
    expect(over.slid).toBe(0);

    const up = boarded(land([floor, hill(35)]), [0, 0, 4]);
    expect(run(up, 8, pilot({ forward: 1 })).modes.has('climb')).toBe(false);
    expect(up.position.y).toBeGreaterThan(5);
  });

  it('is stopped by the edge of the chart', () => {
    const suit = boarded(land([floor], -Infinity, 12));
    run(suit, 8, pilot({ forward: 1 }));
    expect(suit.halt).toBe('edge');
    expect(suit.position.z).toBeGreaterThan(-12);
  });

  it('goes with bent knees under a low roof, and never through a wall', () => {
    const suit = boarded(
      land([floor, box(-20, 20, 4.5, 12, -30, -6), box(-20, 20, 0, 12, -40, -20)]),
    );
    run(suit, 5, pilot({ forward: 1 }));
    expect(suit.position.z).toBeLessThan(-7);
    expect(suit.hip.y).toBeLessThan(FRAME.hip - 0.15);
    const met = run(suit, 8, pilot({ forward: 1 }));
    expect(suit.position.z).toBeGreaterThan(-19.4);
    expect(met.modes.has('climb')).toBe(false);
  });
});

describe('the Atlas on a wall', () => {
  const cliff = [floor, box(-15, 15, 0, 12, -40, -5)];

  it('climbs twelve metres, hauls itself over the edge and stands on top', () => {
    const suit = boarded(land(cliff));
    const climb = run(suit, 40, pilot({ forward: 1 }), on, () => suit.position.z < -9);
    expect(climb.modes.has('climb')).toBe(true);
    expect(climb.modes.has('haul')).toBe(true);
    expect(suit.position.z).toBeLessThan(-9);
    expect(suit.position.y).toBeCloseTo(12, 0);
    expect(climb.harm).toBe(0);
    expect(climb.used).toBeGreaterThan(2);
  });

  it('knows what it could climb before it gets there, and only when its pilot looks that way', () => {
    const [north, aside] = [new Vector3(0, -0.3, -1), new Vector3(1, 0, 0)];
    const suit = boarded(land(cliff), [0, 0, -1]);
    expect(suit.climbable(north)).toBe(true);
    expect(suit.climbable(aside)).toBe(false);
    expect(boarded(land(cliff), [0, 0, 6]).climbable(north)).toBe(false);
    // A slope and a step are walked up, and under a low roof there is nowhere to go.
    expect(boarded(land([floor, hill(35)]), [0, 0, 2]).climbable(north)).toBe(false);
    expect(boarded(land([floor, box(-9, 9, 0, 1, -12, -4)])).climbable(north)).toBe(false);
    const roofed = [floor, box(-20, 20, 4.5, 12, -30, 6), box(-20, 20, 0, 12, -40, -4)];
    expect(boarded(land(roofed)).climbable(north)).toBe(false);
    run(suit, 6, pilot({ forward: 1 }));
    expect(suit.mode).toBe('climb');
    expect(suit.climbable(north)).toBe(false);
  });

  it('goes round a rock that juts out over it', () => {
    const suit = boarded(land([...cliff, box(-15, 15, 6, 7, -6, -4)]));
    run(suit, 60, pilot({ forward: 1 }), on, () => suit.position.z < -7);
    expect(suit.position.z).toBeLessThan(-7);
    expect(suit.position.y).toBeCloseTo(12, 0);
  });

  it('always climbs out, on a flat cell and from the bottom of the sea too', () => {
    const suit = boarded(land(cliff, 9));
    const climb = run(suit, 90, pilot({ forward: 1 }), flat, () => suit.position.z < -7);
    expect(suit.position.z).toBeLessThan(-7);
    expect(suit.position.y).toBeGreaterThan(11);
    expect(climb.used).toBe(0);
  });

  it('holds on while nobody asks for anything, and lets go when it is told to', () => {
    const suit = boarded(land(cliff));
    run(suit, 6, pilot({ forward: 1 }));
    expect(suit.mode).toBe('climb');
    const at = suit.position.clone();
    run(suit, 3, pilot());
    expect(suit.position.distanceTo(at)).toBeLessThan(0.3);
    expect(suit.arms.some(({ down }) => down)).toBe(true);
    const fall = run(suit, 4, (t) => pilot({ drop: t < 0.1 }));
    expect(fall.modes.has('air')).toBe(true);
    expect(suit.position.y).toBeLessThan(0.3);
    expect(suit.position.z).toBeGreaterThan(at.z);
  });
});

describe('the Atlas with nothing under it', () => {
  const deep = land([box(-300, 300, -80, -60, -300, 300)], 0);

  it('sinks at a steady rate and lands unharmed', () => {
    const suit = boarded(deep, [0, -5, 0]);
    run(suit, 4, pilot());
    expect(suit.mode).toBe('sink');
    const from = suit.position.y;
    run(suit, 5, pilot());
    expect((from - suit.position.y) / 5).toBeCloseTo(3, 0);
    const faster = run(suit, 3, pilot({ drop: true }));
    expect(faster.down).toBeLessThan(-6);
    const landed = run(suit, 15, pilot());
    expect(suit.mode).toBe('stand');
    expect(suit.position.y).toBeCloseTo(-60, 0);
    expect(landed.harm).toBe(0);
  });

  it('rises through water for as long as it is asked to', () => {
    const suit = boarded(deep, [0, -60, 0]);
    const rise = run(suit, 12, pilot({ rise: true }));
    expect(suit.position.y).toBeGreaterThan(-26);
    expect(rise.up).toBeLessThan(4.6);
    expect(rise.used).toBeGreaterThan(3);
  });

  it('brakes before it lands, and a hard landing brings it to its knee', () => {
    const suit = boarded(land([floor]), [0, 40, 0]);
    const soft = run(suit, 8, pilot());
    expect(soft.down).toBeLessThan(-12);
    expect(soft.harm).toBe(0);
    expect(suit.position.y).toBeLessThan(0.3);
    expect(suit.bow).toBe(0);

    const hard = boarded(land([floor]), [0, 14, 0]);
    let knelt = 0;
    const blow = run(hard, 3, () => {
      knelt = Math.max(knelt, hard.bow);
      return pilot({ drop: true });
    });
    expect(knelt).toBe(1);
    expect(blow.harm).toBeGreaterThan(0.01);
    expect(blow.harm).toBeLessThan(0.3);
    run(hard, 3, pilot());
    expect(hard.bow).toBe(0);
  });

  it('jumps a long way on land and comes down again, however long the jets are held', () => {
    const suit = boarded(land([floor]));
    const jump = run(suit, 5, pilot({ rise: true, forward: 1 }));
    expect(jump.high).toBeGreaterThan(2);
    expect(jump.high).toBeLessThan(7);
    expect(suit.position.y).toBeLessThan(5);
    let grounded = 0;
    run(suit, 8, () => {
      if (suit.legs.some(({ down }) => down)) grounded++;
      return pilot({ rise: true });
    });
    expect(grounded).toBeGreaterThan(10);
  });

  it('passes through nothing at sixty metres a second', () => {
    const suit = boarded(land([floor, box(-60, 60, 20, 20.3, -60, 60)]), [0, 60, 0]);
    suit.velocity.set(0, -60, 0);
    run(suit, 4, pilot({ drop: true }));
    expect(suit.position.y).toBeGreaterThan(20);
  });

  it('comes up by itself once the ballast is gone, and floats', () => {
    const suit = boarded(deep, [0, -60, 0]);
    suit.surface();
    const rise = run(suit, 60, null, flat);
    expect(rise.used).toBe(0);
    expect(suit.mode).toBe('float');
    expect(suit.light).toBe(true);
    expect(suit.hip.y).toBeGreaterThan(-2.5);
    expect(suit.hip.y).toBeLessThan(0);
  });
});

describe('the Atlas with nobody in it', () => {
  it('goes down on one knee and sleeps, and wakes for whoever comes back', () => {
    const suit = boarded(land([floor]));
    run(suit, 2, pilot({ forward: 1 }));
    run(suit, 12, null);
    expect(suit.mode).toBe('kneel');
    expect(suit.bow).toBe(1);
    expect(suit.asleep).toBe(true);
    const at = suit.position.clone();
    expect(run(suit, 10, null).used).toBe(0);
    expect(suit.position.distanceTo(at)).toBe(0);
    // It cannot walk before it is on its feet.
    run(suit, 1, pilot({ forward: 1 }));
    expect(suit.asleep).toBe(false);
    expect(suit.position.distanceTo(at)).toBeLessThan(1);
    run(suit, 3, pilot({ forward: 1 }));
    expect(suit.position.distanceTo(at)).toBeGreaterThan(4);
  });

  it('gives back the same place that it was put in', () => {
    const terrain = land([floor]);
    const pose = Atlas.rest(terrain, 4, 6, -3, 1.1);
    if (!pose) throw new Error('Nowhere to kneel');
    const suit = new Atlas(terrain);
    suit.place(pose);
    run(suit, 6, null);
    const kept = suit.capture();
    const again = new Atlas(terrain);
    again.place(kept);
    run(again, 6, null);
    const back = again.capture();
    for (const [i, x] of kept.position.entries()) expect(back.position[i]).toBeCloseTo(x, 2);
    for (const [i, x] of kept.turn.entries()) expect(back.turn[i]).toBeCloseTo(x, 2);
    expect(again.heading).toBeCloseTo(1.1, 2);
  });

  it('finds no room to kneel on an edge or against a wall', () => {
    expect(Atlas.rest(land([box(-9, 0, -5, 0, -9, 9)]), 0, 4, 0, 0)).toBeNull();
    expect(Atlas.rest(land([floor, box(-9, 9, 0, 6, -9, -1)]), 0, 4, 0, 0)).toBeNull();
  });
});

describe('the arms of the Atlas', () => {
  it('put the cutter and the claw where they are wanted', () => {
    const suit = boarded(land([floor]));
    const [work, grasp]: Vec3[] = [
      [1.2, 2.6, -2.2],
      [-1.4, 1.6, -2],
    ];
    run(suit, 2, pilot({ work: work ?? null, grasp: grasp ?? null }));
    const [claw, cutter] = suit.arms;
    expect(cutter.task).toBe('work');
    expect(cutter.at.distanceTo(new Vector3(...(work ?? [])))).toBeLessThan(0.1);
    expect(cutter.press).toBeGreaterThan(0.9);
    expect(claw.at.distanceTo(new Vector3(...(grasp ?? [])))).toBeLessThan(0.1);
    run(suit, 1, pilot());
    expect(cutter.task).toBe('hang');
  });
});

describe('a long walk in an Atlas', () => {
  const field = land(
    [
      box(-300, 300, -20, 0, -40, 300),
      box(-300, 300, -30, -14, -300, -40),
      box(-12, 6, 0, 0.9, -14, -8),
      box(8, 20, 0, 9, -20, -6),
      box(-25, -18, 0, 2.6, -10, 20),
      box(-14, 0, 4.4, 8, 10, 24),
    ],
    -3,
  );
  it.each([1, 2, 3])('is made of numbers all the way (%i)', (seed) => {
    const suit = boarded(field);
    let luck = seed * 7919;
    const next = () => (luck = (luck * 16807) % 2147483647) / 2147483647;
    let how = pilot();
    for (let i = 0; i < 60; i++) {
      if (i % 3 === 0)
        how = pilot({
          forward: next() > 0.15 ? 1 : -1,
          right: next() > 0.7 ? 1 : 0,
          fast: next() > 0.5,
          rise: next() > 0.8,
          drop: next() > 0.9,
          yaw: next() * Math.PI * 2,
          pitch: next() - 0.5,
          work: next() > 0.8 ? [next() * 40 - 20, 2, next() * 40 - 20] : null,
        });
      const log = run(suit, 1, how, next() > 0.1 ? on : flat);
      expect(log.slid).toBe(0);
      expect(numbers(suit).every(Number.isFinite)).toBe(true);
      expect(suit.hip.y).toBeGreaterThan(-14);
    }
  });
});
