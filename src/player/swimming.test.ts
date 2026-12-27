import { PerspectiveCamera } from 'three';
import { expect, it, vi } from 'vitest';
import {
  FIXED_TIMESTEP_SECONDS as dt,
  type GameServices,
  type InputAction,
  type Vec3,
} from '../contracts';
import { TypedEventBus } from '../core';
import { HeldBreath } from '../expedition/held-breath';
import { FirstPersonController } from './first-person-controller';
import { CRAWL } from './momentum';
import type { HandDrive } from './tow';

/** A swimmer's body is this much higher than the feet of somebody whose eyes are as high. */
const LIFT = 1.14;

function pool(
  x = 210,
  y = 0,
  current: Vec3 | null = null,
  bed = -10,
  inAirStream = () => false,
  roof = false,
  hasReserve = () => false,
  risingCurrent = () => false,
  drive?: () => HandDrive | null,
  room?: () => { stale: boolean } | null,
  still = () => 0,
  laden = () => false,
  holdsBreath = () => false,
) {
  const feet: [number, number, number] = [x, y, 0];
  const held = new Set<InputAction>();
  const pressed = new Set<InputAction>();
  const camera = new PerspectiveCamera();
  const clock = { frame: 0, paused: false };
  const bus = new TypedEventBus();
  const emit = vi.spyOn(bus, 'emit');
  const heightAt = (x: number) => (x >= 200 ? bed : 0);
  const move = vi.fn(([dx, dy, dz]: Vec3) => {
    const old = feet[1];
    feet[0] += dx;
    const floor = heightAt(feet[0]);
    feet[1] = Math.max(floor, old + dy);
    feet[2] += dz;
    return {
      position: feet,
      grounded: feet[1] === floor,
      applied: [dx, feet[1] - old, dz] as Vec3,
    };
  });
  let tall = 1.8;
  const player = new FirstPersonController({
    toggleCrouch: true,
    hasReserve,
    risingCurrent,
    inAirStream,
    still,
    laden,
    holdsBreath,
    ...(drive && { drive }),
  });
  player.init({
    clock,
    bus,
    render: { camera },
    world: {
      heightAt,
      spawnPoint: () => feet,
      setFocus: vi.fn(),
      sampleWater: ([x, y]) => {
        const air = room?.();
        if (air)
          return { surfaceY: null, submerged: false, depth: 0, current: null, around: -y, ...air };
        return {
          surfaceY: x >= 200 ? 0 : null,
          submerged: x >= 200 && y < 0,
          depth: x >= 200 ? Math.max(0, -y) : 0,
          current,
        };
      },
    },
    physics: {
      raycast: () =>
        roof
          ? {
              point: [210, -4, 0],
              normal: [0, -0.8, -0.6],
              distance: 0.7,
              group: 'static',
              userData: null,
            }
          : null,
      createCharacter: () => ({
        position: feet,
        get grounded() {
          return feet[1] === heightAt(feet[0]);
        },
        move,
        trySetHeight: (next, shift = 0) => {
          feet[1] = Math.max(
            Math.min(heightAt(feet[0]), feet[1]),
            feet[1] + Math.max(Math.min(shift, Math.max(0, tall - next)), Math.min(0, tall - next)),
          );
          tall = next;
          return true;
        },
        teleport: ([x, y, z]) => {
          feet.splice(0, 3, x, y, z);
        },
        dispose: vi.fn(),
      }),
    },
    input: {
      isDown: (a) => held.has(a),
      amount: (a) => Number(held.has(a)),
      wasPressed: (a) => pressed.has(a),
      lookDelta: () => [0, 0],
    },
  });
  function advance(steps: number, perFrame = 1) {
    for (let n = 0; n < steps; n += perFrame) {
      for (let i = 0; i < perFrame; i++) player.fixedUpdate(dt);
      player.update(dt * perFrame, 1);
      pressed.clear();
      clock.frame++;
    }
  }
  const media = () =>
    emit.mock.calls
      .filter(([event]) => event === 'player:medium-changed')
      .map(([, value]) => value as { medium: string; depth: number });
  return { feet, held, pressed, clock, camera, emit, move, advance, media, player, bus };
}

it.each([1, 2])('falls into buoyant surface travel at %i steps per frame', (steps) => {
  const { feet, held, camera, advance, emit, media } = pool();
  advance(180, steps);
  expect(camera.position.y).toBeCloseTo(0.22, 3);
  // The head may go under for a moment, and comes up by itself.
  expect(media().at(-1)?.medium ?? 'air').toBe('air');
  expect(emit).toHaveBeenCalledWith('player:movement-mode-changed', {
    previous: 'airborne',
    mode: 'swimming',
  });
  held.add('move_forward');
  held.add('move_right');
  const pace = () => {
    advance(120, steps);
    const from = [feet[0], feet[2]] as const;
    advance(1020, steps);
    return Math.hypot(feet[0] - from[0], feet[2] - from[1]) / 17;
  };
  // Every stroke is a push and a glide, and twelve of them come to the pace of the suit.
  expect(pace()).toBeCloseTo(2.4, 1);
  // Whoever is in a hurry swims a front crawl.
  held.add('sprint');
  expect(pace()).toBeCloseTo(2.4 * CRAWL, 1);
});

it('swims a front crawl only at the surface, ahead, and with both arms free', () => {
  let laden = false;
  const no = () => false;
  const { held, advance, player } = pool(
    ...([210, 0, null, -10, no, false, no, no, undefined, undefined, () => 0] as const),
    () => laden,
  );
  const crawl = () => player.motion.crawl ?? 0;
  advance(180);
  held.add('sprint');
  advance(120);
  expect(crawl()).toBe(0);
  held.add('move_forward');
  advance(120);
  expect(crawl()).toBeGreaterThan(0.95);
  laden = true;
  advance(180);
  expect(crawl()).toBe(0);
  laden = false;
  held.add('swim_down');
  advance(240);
  held.delete('swim_down');
  advance(60);
  expect(crawl()).toBe(0);
});

it('pushes with every stroke, glides after it, and coasts to a stop', () => {
  const { feet, held, advance, player } = pool(210, -4);
  held.add('move_forward');
  const speed = () => {
    const from = feet[2];
    advance(1);
    return (from - feet[2]) / dt;
  };
  expect(speed()).toBeLessThan(0.6);
  advance(90);
  const paces = Array.from({ length: 90 }, speed);
  expect(Math.max(...paces)).toBeGreaterThan(2.6);
  expect(Math.min(...paces)).toBeLessThan(2.2);
  expect(Math.min(...paces)).toBeGreaterThan(1.6);
  expect(player.motion.turn).toBeGreaterThan(1.7);
  held.clear();
  const from = feet[2];
  const turn = player.motion.turn;
  advance(90);
  expect(from - feet[2]).toBeGreaterThan(0.3);
  expect(from - feet[2]).toBeLessThan(0.9);
  expect(player.motion.turn).toBeCloseTo(turn);
  const still = feet[2];
  advance(30);
  expect(feet[2]).toBe(still);
});

it('goes under when it falls in, and comes up again by itself', () => {
  const { camera, advance, media, held } = pool(210, 3);
  advance(70);
  expect(media().map((e) => e.medium)).toEqual(['water']);
  advance(300);
  expect(camera.position.y).toBeCloseTo(0.22, 2);
  expect(media().map((e) => e.medium)).toEqual(['water', 'air']);
  // Whoever dives on purpose stays down.
  const other = pool(210, 3);
  other.held.add('swim_down');
  other.advance(120);
  other.held.clear();
  other.advance(100);
  const deep = other.camera.position.y;
  expect(deep).toBeLessThan(-1);
  other.advance(120);
  expect(other.camera.position.y).toBeCloseTo(deep, 3);
  expect(held.size).toBe(0);
});

it('dives to the floor, respects pause, resurfaces and leaves without buffered land actions', () => {
  const { feet, pressed, held, advance, media, emit, camera, clock } = pool(201, -1.4);
  held.add('swim_down');
  pressed.add('crouch');
  advance(300);
  expect(feet[1]).toBe(-10);
  expect(media().map((e) => e.medium)).toEqual(['water']);
  expect(media()[0]?.depth).toBeGreaterThan(0);
  expect(emit).toHaveBeenCalledWith('player:movement-mode-changed', {
    previous: 'swimming',
    mode: 'diving',
  });
  held.clear();
  clock.paused = true;
  advance(60);
  expect(feet[1]).toBe(-10);
  clock.paused = false;
  held.add('swim_up');
  pressed.add('jump');
  advance(300);
  expect(camera.position.y).toBeCloseTo(0.22, 2);
  expect(media()).toHaveLength(2);
  expect(media()[1]).toEqual({ medium: 'air', depth: 0 });
  held.add('move_left');
  advance(120);
  expect(feet[0]).toBeLessThan(200);
  expect(feet[1]).toBe(0);
  expect(camera.position.y).toBeCloseTo(1.62);
  expect(emit).toHaveBeenLastCalledWith('player:movement-mode-changed', {
    previous: 'swimming',
    mode: 'walking',
  });
});

it('changes medium at the interpolated eye, including submerged spawn', () => {
  const { media, player, feet } = pool(210, -2);
  expect(media()[0]?.depth).toBeCloseTo(0.38);
  player.fixedUpdate(dt);
  feet[1] = -0.3;
  player.update(dt, 0);
  expect(media()).toHaveLength(1);
  player.update(dt, 1);
  expect(media()[1]?.medium).toBe('air');
});

it('holds depth against vertical flow while drifting with horizontal currents', () => {
  const { feet, advance } = pool(210, -4, [1, 0.5, -0.5]);
  advance(60);
  expect(feet[0]).toBeCloseTo(211);
  expect(feet[2]).toBeCloseTo(-0.5);
  expect(feet[1]).toBeCloseTo(-4 + LIFT);
});

it.each([1, 2])('holds on release in both directions until exhausted (%i steps)', (steps) => {
  const { held, advance, camera, media, player, bus } = pool(210, -1.4);
  held.add('swim_down');
  advance(120, steps);
  held.clear();
  const released = camera.position.y;
  expect(released).toBeLessThan(-3);
  advance(90, steps);
  const saved = player.saveProvider().capture();
  const deep = camera.position.y;
  expect(released - deep).toBeLessThan(0.6);
  advance(180, steps);
  expect(camera.position.y).toBe(deep);
  held.add('swim_up');
  advance(50, steps);
  held.clear();
  advance(90, steps);
  const shallow = camera.position.y;
  expect(shallow).toBeGreaterThan(deep);
  expect(shallow).toBeLessThan(0);
  advance(180, steps);
  expect(camera.position.y).toBe(shallow);
  player.saveProvider().restore(saved);
  const exhausted = vi.fn();
  bus.on('player:dive-changed', ({ phase, breath }) => {
    if (phase === 'ascending') {
      expect(breath).toBe(0);
      exhausted();
    }
  });
  for (let i = 0; i < 2200 && !exhausted.mock.calls.length; i += steps) {
    expect(camera.position.y).toBe(deep);
    advance(steps, steps);
  }
  expect(exhausted).toHaveBeenCalled();
  advance(240, steps);
  expect(media().map((e) => e.medium)).toEqual(['water', 'air']);
});

it('updates mode and eye medium immediately on a paused teleport into and out of water', () => {
  const { player, bus, camera, clock, media } = pool(0);
  clock.paused = true;
  for (const [position, mode] of [
    [[205, -4, 0], 'diving'],
    [[205, -1.4, 0], 'swimming'],
    [[0, 2, 0], 'airborne'],
  ] as const) {
    bus.emit('debug:teleport-requested', { position });
    player.update(0, 0);
    expect(camera.position.y).toBeCloseTo(position[1] + 1.62);
    const saved = player.saveProvider().capture();
    expect(saved.mode).toBe(mode);
    expect(saved.low).toBe(mode === 'airborne' ? undefined : true);
    expect(saved.position[1]).toBeCloseTo(position[1] + (saved.low ? LIFT : 0));
  }
  expect(media().map((e) => e.medium)).toEqual(['water', 'air']);
});

it.each([1, 2])('warns, forces ascent and recovers with descent held (%i steps)', (steps) => {
  const { held, advance, bus, camera, clock } = pool(210, -10);
  const transitions: string[] = [];
  bus.on('player:dive-changed', ({ phase }) => {
    if (phase !== transitions.at(-1)) transitions.push(phase);
  });
  held.add('swim_down');
  advance(60, steps);
  clock.paused = true;
  advance(1800, steps);
  expect(transitions).toEqual(['submerged']);
  clock.paused = false;
  advance(1200, steps);
  expect(transitions).toEqual(['submerged', 'low', 'ascending']);
  advance(234, steps);
  expect(camera.position.y).toBeGreaterThan(0);
  // Keep holding down throughout recovery. Only a fresh press should dive.
  advance(270, steps);
  expect(transitions.slice(-2)).toEqual(['recovering', 'ready']);
  expect(camera.position.y).toBeGreaterThan(0);
  held.clear();
  advance(2, steps);
  held.add('swim_down');
  advance(60, steps);
  expect(camera.position.y).toBeLessThan(-1);
});

it('charges more at depth and clears the reserve warning on restore', () => {
  const { held, advance, bus, player } = pool(210, -10);
  const saved = player.saveProvider().capture();
  let reserve = 1;
  bus.on('player:dive-changed', ({ breath }) => {
    reserve = breath;
  });
  held.add('swim_down');
  // The earlier warning can fire just above a quarter. Wait for the next
  // ten-percent band so the sample measures depletion, not warning time.
  advance(1020);
  expect(reserve).toBeLessThan(0.25);
  player.saveProvider().restore(saved);
  expect(reserve).toBe(1);
});

it.each([
  [10, 0, 0.35, 0.45],
  [20, 60, 0.7, 0.85],
] as const)('keeps enough reserve for a controlled %i m return', (depth, dwell, min, max) => {
  const { camera, bus, held, advance } = pool(210, -1.4, null, -depth - 0.48);
  let used = 0;
  bus.on('player:dive-changed', ({ phase, breath }) => {
    expect(phase).not.toBe('ascending');
    if (phase === 'recovering') used = Math.max(used, 1 - breath);
  });
  held.add('swim_down');
  for (let i = 0; i < 900 && camera.position.y > -depth + 0.001; i++) advance(1);
  expect(camera.position.y).toBeCloseTo(-depth, 2);
  advance(dwell);
  held.clear();
  held.add('swim_up');
  advance(600);
  expect(camera.position.y).toBeGreaterThan(0);
  expect(used).toBeGreaterThanOrEqual(min);
  expect(used).toBeLessThanOrEqual(max);
});

it('refills in still water without changing eye depth or medium, then resumes drift', () => {
  let inside = false;
  const { advance, bus, feet, media } = pool(210, -6, [0, 0, -0.16], -10, () => inside);
  let reserve = 0;
  bus.on('player:dive-changed', (e) => {
    reserve = e.breath;
    expect(e.depth).toBeCloseTo(4.38);
  });
  advance(600);
  expect(reserve).toBeLessThan(0.7);
  inside = true;
  advance(240);
  expect(reserve).toBe(1);
  expect(feet[2]).toBeCloseTo(-1.6);
  inside = false;
  advance(60);
  expect(feet[2]).toBeCloseTo(-1.76);
  expect(media()).toHaveLength(1);
});

it.each([1, 2])(
  'follows sloping cover on ascent and yields to steering at %i steps per frame',
  (steps) => {
    const { advance, feet, held, player } = pool(210, -9, null, -10, undefined, true);
    advance(30, steps);
    expect(player.bracing).toBe(false);
    held.add('swim_up');
    advance(30, steps);
    expect(feet[2]).toBeCloseTo(-0.48);
    expect(player.bracing).toBe(true);
    held.add('move_back');
    advance(60, steps);
    expect(feet[2]).toBeGreaterThan(0.72);
    held.clear();
    advance(2, steps);
    expect(player.bracing).toBe(false);
  },
);

it.each([1, 2])('glides on explicit descent and brakes at depth at %i steps per frame', (steps) => {
  const { held, advance, player, feet } = pool(210, -4, null, -100);
  held.add('sprint');
  advance(60, steps);
  expect(feet[1]).toBeCloseTo(-4 + LIFT);
  held.add('swim_down');
  advance(60, steps);
  const released = feet[1];
  expect(released).toBeLessThan(-7.7 + LIFT);
  expect(released).toBeGreaterThan(-8.2 + LIFT);
  expect(player.gliding).toBe(true);
  held.delete('swim_down');
  advance(90, steps);
  const stop = feet[1];
  expect(released - stop).toBeLessThan(1);
  advance(60, steps);
  expect(feet[1]).toBe(stop);
  expect(player.gliding).toBe(false);
  held.add('swim_down');
  advance(1200, steps);
  expect(player.gliding).toBe(false);
});

it('can reach the deep floor and hold position with the field reserve', () => {
  for (const equipped of [false, true]) {
    const { held, advance, feet } = pool(210, -1.6, null, -53, undefined, false, () => equipped);
    held.add('swim_down');
    advance(60 * 28);
    expect(feet[1] === -53).toBe(equipped);
  }
});

it('stays where it is while a hand is on an animal, and is carried on afterwards', () => {
  let still = 0;
  const hold = () => still;
  const { feet, held, advance } = pool(
    ...([
      210,
      -5,
      [0.3, 0.2, 0.3],
      -10,
      undefined,
      false,
      undefined,
      undefined,
      undefined,
    ] as const),
    undefined,
    hold,
  );
  advance(30);
  still = 1;
  held.add('move_forward');
  held.add('swim_up');
  const at = [...feet];
  advance(120);
  expect(feet).toEqual(at);
  still = 0;
  held.clear();
  advance(60);
  expect(feet[0]).toBeGreaterThan((at[0] ?? 0) + 0.2);
});

it('leaves depth under player control in the rising current', () => {
  const { feet, held, advance } = pool(
    210,
    -41,
    null,
    -53,
    undefined,
    false,
    undefined,
    () => true,
  );
  advance(60);
  expect(feet[1]).toBeCloseTo(-41 + LIFT);
  held.add('swim_up');
  advance(60);
  expect(feet[1]).toBeGreaterThan(-36.5);
  held.clear();
  advance(90);
  const stop = feet[1];
  advance(30);
  expect(feet[1]).toBe(stop);
});

it.each([false, true])('leaves time to act on the deep warning with reserve %s', (reserve) => {
  const { camera, held, advance, bus } = pool(
    210,
    -27.62,
    null,
    -27.62,
    undefined,
    false,
    () => reserve,
  );
  const phases = new Set<string>();
  bus.on('player:dive-changed', ({ phase }) => {
    phases.add(phase);
  });
  for (let i = 0; i < 2500 && !phases.has('low'); i++) advance(1);
  expect(phases.has('low')).toBe(true);
  advance(90);
  held.add('swim_up');
  advance(660);
  expect(camera.position.y).toBeGreaterThan(0);
  expect(phases.has('ascending')).toBe(false);
});

it('leaves somebody who is out of air to steer where up is no way out', () => {
  // A floor of a cave: the ground that is charted from above lies over their head.
  const cave = (y: number) => {
    const world = pool(210, y, null, -400);
    const said: string[] = [];
    world.bus.on('ui:notification', ({ text }) => said.push(text));
    return { ...world, said };
  };
  const { held, advance, feet, bus, said } = cave(-300);
  let last = 1;
  bus.on('player:dive-changed', ({ breath }) => {
    last = breath;
  });
  for (let i = 0; i < 40 && last > 0; i++) advance(60);
  expect(last).toBe(0);
  expect(said).toEqual(['Low breath. Find air.', 'Out of breath. Get to air now, any air.']);
  const stop = feet[1];
  advance(60);
  expect(feet[1]).toBe(stop);
  held.add('swim_down');
  advance(60);
  expect(feet[1]).toBeLessThan(stop - 1);
  held.clear();
  held.add('swim_up');
  advance(120);
  expect(feet[1]).toBeGreaterThan(stop);
});

it('breathes what is in the hand before what is in the lungs, and wastes none', () => {
  const { advance, player, bus } = pool(210, -8);
  let last = 1;
  bus.on('player:dive-changed', ({ breath }) => {
    last = breath;
  });
  expect(player.refillAir(2.5)).toBe(false);
  advance(300);
  const before = last;
  expect(before).toBeLessThan(0.9);
  expect(player.refillAir(2.5)).toBe(true);
  // One lungful has been refilled, and there is more than another one still to come.
  advance(900);
  expect(last).toBe(1);
  expect(player.refillAir(2.5)).toBe(false);
  for (let i = 0; i < 80 && last === 1; i++) advance(60);
  expect(last).toBeLessThan(1);
});

it('spends no air on a held breath, and still runs out however often it is held', () => {
  const chest = new HeldBreath({ free: () => true, pace: () => 0, fear: () => 0 });
  const none = undefined;
  const { advance, player, bus, clock } = pool(
    ...([210, -8, null, -10, none, none, none, none, none, none, none, none] as const),
    () => chest.holding,
  );
  let down = false;
  chest.init({
    bus,
    clock,
    input: { isDown: () => down },
    audio: { play: () => undefined },
  } as unknown as GameServices);
  const step = (key: boolean) => {
    down = key;
    chest.update(dt);
    advance(1);
  };
  step(false);
  const before = player.air;
  for (let t = 0; t < 20; t += dt) step(true);
  expect(chest.holding).toBe(true);
  expect(player.air).toBe(before);
  // As many short ones as their chest allows, with the shortest gap between them.
  let lasted = 0;
  for (; lasted < 200 && player.air > 0; lasted += dt) step(!chest.holding);
  expect(player.air).toBe(0);
  expect(lasted).toBeLessThan(90);
});

it('cannot hold against a current that goes down faster than anybody swims', () => {
  const drop = (flow: number, up = false) => {
    const { feet, held, advance } = pool(210, -20, [0, flow, 0], -100);
    if (up) held.add('swim_up');
    advance(60);
    return feet[1] + 20 - LIFT;
  };
  expect(drop(-1.5)).toBeCloseTo(0);
  expect(drop(-5)).toBeCloseTo(-3, 1);
  expect(drop(4.4)).toBeCloseTo(2.4, 1);
  // Swimming against it loses less than letting go does not.
  expect(drop(-5, true)).toBeLessThan(0);
  expect(drop(-5, true)).toBeGreaterThan(-3.2);
});

function towed(charge = 1) {
  const state = { charge, load: 0, spent: 0, fitted: true };
  const world = pool(210, -3, null, -10, undefined, false, undefined, undefined, () =>
    state.fitted
      ? {
          speed: 5,
          handling: 1,
          get charge() {
            return state.charge;
          },
          stream: () => undefined,
          run: (load, step) => {
            state.load = load;
            state.spent += load * step;
          },
        }
      : null,
  );
  return { ...world, state };
}

it('is pulled along by a handheld drive while sprint is held, and only then', () => {
  const strokes = towed();
  strokes.held.add('move_forward');
  strokes.advance(120);
  expect(strokes.state.spent).toBe(0);
  const swum = -strokes.feet[2];

  const { feet, held, advance, state } = towed();
  held.add('move_forward').add('sprint');
  advance(120);
  expect(-feet[2]).toBeGreaterThan(swum * 2);
  expect(state.load).toBeGreaterThan(0.6);
  // Letting go coasts. Pulling back stops short, and then swims back.
  held.delete('sprint');
  held.delete('move_forward');
  const from = feet[2];
  advance(30);
  const coasted = from - feet[2];
  expect(coasted).toBeGreaterThan(1);
  expect(state.load).toBe(0);
  held.add('sprint').add('move_back');
  const before = feet[2];
  let furthest = before;
  for (let i = 0; i < 60; i++) {
    advance(1);
    furthest = Math.min(furthest, feet[2]);
  }
  expect(before - furthest).toBeLessThan(coasted / 2);
  expect(feet[2]).toBeGreaterThan(furthest);
});

it('breathes and walks in a dry room on the sea bed, slowly when nothing moves the air', () => {
  let air: { stale: boolean } | null = null;
  const none = () => false;
  const { bus, held, feet, camera, advance, media } = pool(
    210,
    -9,
    null,
    -10,
    none,
    false,
    none,
    none,
    undefined,
    () => air,
  );
  let breath = 1;
  bus.on('player:dive-changed', (event) => {
    breath = event.breath;
  });
  held.add('swim_down');
  advance(900);
  const spent = breath;
  expect(spent).toBeLessThan(0.75);
  held.clear();
  air = { stale: true };
  advance(120);
  expect(feet[1]).toBe(-10);
  expect(camera.position.y).toBeCloseTo(-10 + 1.62, 1);
  expect(media().at(-1)).toMatchObject({ medium: 'air', depth: 0 });
  expect(media().at(-1)).toHaveProperty('around');
  expect(breath).toBeGreaterThan(spent);
  expect(breath).toBeLessThan(spent + 0.1);
  air = { stale: false };
  advance(240);
  expect(breath).toBe(1);
  air = null;
  advance(60);
  expect(media().at(-1)).toMatchObject({ medium: 'water' });
});

it('never lifts a swimmer out of the water, and a flat drive changes nothing', () => {
  const { feet, held, advance } = towed();
  held.add('sprint').add('swim_up');
  advance(240);
  expect(feet[1]).toBeLessThan(0);
  const flat = towed(0);
  flat.held.add('sprint').add('move_forward');
  flat.advance(120);
  const plain = pool(210, -3);
  plain.held.add('sprint').add('move_forward');
  plain.advance(120);
  expect(flat.feet[2]).toBeCloseTo(plain.feet[2], 2);
  expect(flat.state.spent).toBe(0);
});

it('forgets its momentum when it is taken off or the swimmer is moved', () => {
  const { feet, held, advance, state } = towed();
  held.add('move_forward').add('sprint');
  advance(120);
  held.clear();
  state.fitted = false;
  const from = feet[2];
  advance(30);
  expect(Math.abs(feet[2] - from)).toBeLessThan(0.05);
});

it('says how fast they take themselves up or down, whatever the sea does with them', () => {
  const { feet, held, advance, player } = pool(210, -300, [0, 4, 0], -400);
  advance(60);
  expect(player.climb).toBe(0);
  held.add('swim_up');
  advance(30);
  expect(player.climb).toBeGreaterThan(1.5);
  expect(player.climb).toBeLessThan(3.4);
  held.clear();
  const calm = pool(210, -5, null, -60);
  calm.held.add('swim_down').add('sprint');
  calm.advance(90);
  expect(calm.player.climb).toBeCloseTo(-4.4, 1);
  // On the bottom they go nowhere, however hard they try.
  calm.advance(900);
  expect(calm.feet[1]).toBe(-60);
  expect(calm.player.climb).toBeCloseTo(0);
  expect(feet[1]).toBeGreaterThan(-300);

  const helped = pool(210, -100, null, -400, undefined, false, undefined, () => true);
  helped.held.add('swim_up');
  helped.advance(120);
  expect(helped.player.climb).toBeLessThan(2.7);
});
