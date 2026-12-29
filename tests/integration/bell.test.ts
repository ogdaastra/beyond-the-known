import { PerspectiveCamera } from 'three';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import type {
  EntityId,
  GameServices,
  InputAction,
  PhysicsService,
  SaveSlotId,
  Vec3,
} from '../../src/contracts';
import { TypedEventBus } from '../../src/core';
import { DivingBell } from '../../src/expedition/bell/diving-bell';
import { BALL, Hang, SWAY } from '../../src/expedition/bell/hang';
import { DECK, EYE, HUNG } from '../../src/expedition/bell/places';
import { bellSave } from '../../src/expedition/bell/save';
import { sights } from '../../src/gameplay/focus-sites';
import { finds } from '../../src/expedition/flue/brood';
import { CABLE, gap, PLUMB, rises } from '../../src/core/flue';
import { layLand, type StandingLand } from './standing-land';

const DT = 1 / 60;
/** Stands in for the page. Nothing here is looked at, so everything is allowed and does nothing. */
const page: unknown = new Proxy(() => undefined, {
  get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : page),
  set: () => true,
  apply: () => page,
  construct: () => page as object,
});

let land: StandingLand;
let physics: PhysicsService;
beforeAll(async () => {
  land = await layLand((x, z) => x >= -5 && x <= -4 && z >= 1 && z <= 2, { under: true });
}, 60_000);
beforeEach(() => {
  vi.stubGlobal('document', page);
  physics = land.fresh();
});
const room = (from: Vec3, way: Vec3, metres: number) =>
  physics.raycast(from, way, metres, ['terrain'])?.distance ?? metres;

function play() {
  const bus = new TypedEventBus();
  const cues: string[] = [];
  bus.on('audio:cue', ({ cue }) => cues.push(cue));
  const notes: string[] = [];
  bus.on('ui:notification', ({ text }) => notes.push(text));
  const saves: string[] = [];
  bus.on('save:requested', ({ reason }) => saves.push(reason));
  const clock = { elapsed: 0, frame: 0, paused: false };
  const camera = new PerspectiveCamera();
  camera.position.set(PLUMB.x, DECK.top + 1.62, PLUMB.z - 3);
  const pressed = new Set<InputAction>();
  const services = {
    ...{ bus, clock, physics },
    input: { wasPressed: (action: InputAction) => pressed.has(action), bindings: () => page },
    render: { camera, add: () => undefined, remove: () => undefined },
    world: { sampleWater: () => ({ submerged: true, depth: 0.4, surfaceY: 0 }) },
  } as unknown as GameServices;
  let feet: Vec3 | null = null;
  const own = { holding: false, gasp: 0, scans: false };
  const targets = {
    register: () => () => undefined,
    relabel: () => undefined,
  };
  const bell = new DivingBell(page as HTMLElement, targets, {
    setDown: (at) => {
      feet = at;
    },
    still: () => false,
    breath: () => own,
    voice: () => 0,
    scans: () => own.scans,
    shaken: () => undefined,
  });
  bell.init(services);
  /** Seconds go by until `test`, with a hand that pushes this way. */
  const run = (seconds: number, stride = { forward: 0, right: 0 }, test?: () => boolean) => {
    let gone = 0;
    for (; gone < seconds && !test?.(); gone += DT) {
      bell.ride()?.step(DT, 0, 0, stride as never);
      clock.elapsed += DT;
      clock.frame++;
      bell.update(DT, 1);
      pressed.clear();
    }
    return gone;
  };
  const press = (action: InputAction) => {
    pressed.add(action);
    run(DT);
  };
  const board = () => {
    bus.emit('interaction:performed', { target: 'bell_ball' as EntityId, verb: 'use' });
    run(2);
  };
  return { bell, bus, cues, notes, saves, own, run, press, board, feet: () => feet };
}

it('hangs clear of every wall, from the float to the end of its cable', () => {
  const hang = new Hang(HUNG, CABLE, room);
  hang.lever = 1;
  for (let i = 0; i < 60 * 200 && hang.arrived !== 'end'; i++) {
    hang.step(DT, [0, 0]);
    expect(hang.bump, `at ${String(hang.at[1])}`).toBe(0);
  }
  expect(hang.arrived).toBe('end');
  for (let deep = 90; deep < CABLE; deep += 6)
    for (let a = 0; a < 8; a++) {
      const way: Vec3 = [Math.cos((a * Math.PI) / 4), 0, Math.sin((a * Math.PI) / 4)];
      expect(room([PLUMB.x, HUNG[1] - deep, PLUMB.z], way, 9), String(deep)).toBeGreaterThan(BALL);
    }
});

it('has all that there is to scan in sight of whoever sits in it', () => {
  for (const [name, at] of Object.entries(finds)) {
    const far = sights.get(name) ?? 0;
    expect(far, name).toBeGreaterThan(0);
    let seen = false;
    // Only the last hangs further down than the cable goes, where nobody comes by themselves.
    const lowest = name === 'flue_row' ? gap[1] : HUNG[1] - CABLE;
    for (let up = -9; up <= 9 && !seen; up++)
      for (const [x, z] of [
        [0, 0],
        [SWAY - 2, 0],
        [2 - SWAY, 0],
        [0, SWAY - 2],
        [0, 2 - SWAY],
      ] as const) {
        const eye: Vec3 = [PLUMB.x + x, Math.max(lowest, at[1] + up) + EYE[1], PLUMB.z + z];
        const [dx, dy, dz] = [at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]];
        const metres = Math.hypot(dx, dy, dz);
        if (metres > far) continue;
        const free = room(eye, [dx / metres, dy / metres, dz / metres], metres);
        seen ||= free > metres - 1.5;
      }
    expect(seen, name).toBe(true);
  }
});

it('is climbed into, lowered, hauled up again and left on the deck', () => {
  const { bell, cues, saves, feet, board, press, run } = play();
  expect(bell.ride()).toBeNull();
  board();
  expect(bell.inside).toBe(true);
  expect(bell.hands).toBe('scan');
  expect(bell.shining).toBeGreaterThan(0.9);
  // Air for as long as they sit in it, wherever it hangs.
  run(DT, { forward: 1, right: 0 });
  run(30);
  expect(bell.hang.lever).toBe(1);
  expect(bell.hang.at[1]).toBeLessThan(-60);
  expect(bell.sample(bell.hullAt ?? [0, 0, 0])).not.toBeNull();
  expect(cues).toContain('bell_under');
  // It cannot be left down there.
  press('interact');
  run(2);
  expect(bell.inside).toBe(true);
  // One push stops it, and the next one hauls.
  run(DT, { forward: -1, right: 0 });
  expect(bell.hang.lever).toBe(0);
  run(DT);
  run(DT, { forward: -1, right: 0 });
  run(60, undefined, () => bell.hang.out <= 0);
  expect(bell.hang.out).toBe(0);
  run(1);
  press('interact');
  run(2);
  expect(bell.inside).toBe(false);
  expect(bell.ride()).toBeNull();
  expect(feet()?.[1]).toBeCloseTo(DECK.top, 0);
  expect(saves).toEqual(['checkpoint']);
});

it('puts out its lamp, and then gives no light at all', () => {
  const { bell, board, press, run } = play();
  board();
  press('lamp');
  run(1);
  expect(bell.shining).toBe(0);
  press('lamp');
  run(2);
  expect(bell.shining).toBeGreaterThan(0.9);
});

it('is never the end of anybody, whatever they do down there', () => {
  // They do nothing, they haul until the cable goes, or they do as the plate says.
  for (const way of ['nothing', 'hauls', 'plate'] as const) {
    const { bell, board, own, press, run, notes } = play();
    board();
    bell.hang.out = 560;
    run(60, undefined, () => bell.brooder.mood === 'coming');
    expect(bell.brooder.mood, way).toBe('coming');
    // The third dial tells them, long before there is anything to feel.
    run(5);
    expect(rises(bell.hang.at) * bell.brooder.breath).toBeLessThan(0.4);
    if (way === 'plate') press('lamp');
    run(60, undefined, () => {
      own.holding = way === 'plate' && bell.brooder.mood === 'feeling';
      return bell.brooder.holds || bell.brooder.mood === 'leaving';
    });
    expect(bell.brooder.holds, way).toBe(way !== 'plate');
    if (way === 'plate') continue;
    if (way === 'hauls') run(DT, { forward: -1, right: 0 });
    const held = run(200, undefined, () => !bell.brooder.holds);
    expect(held, way).toBeLessThan(120);
    if (way === 'hauls') {
      expect(bell.hang.loose).toBe(true);
      expect(notes.join()).toContain('The cable has gone');
      press('interact');
    } else {
      expect(bell.hang.at[1]).toBeCloseTo(gap[1], -1);
      run(DT, { forward: -1, right: 0 });
    }
    expect(
      run(200, undefined, () => bell.hang.out <= 0.01),
      way,
    ).toBeLessThan(180);
    press('interact');
    run(2);
    expect(bell.inside, way).toBe(false);
  }
}, 20_000);

it('puts whoever saved in there back on the float, and remembers whom she has met', () => {
  const one = play();
  one.board();
  one.bell.brooder.met = 2;
  const section = bellSave(one.bell);
  const saved = section.parse(JSON.parse(JSON.stringify(section.capture())));
  expect(saved).toEqual({ met: 2, taken: 0, inside: true });

  const other = play();
  bellSave(other.bell).restore(saved);
  other.bus.emit('save:loaded', { slot: 'slot_1' as SaveSlotId });
  expect(other.feet()?.[1]).toBeCloseTo(DECK.top, 0);
  expect(other.bell.inside).toBe(false);
  expect(other.bell.brooder.met).toBe(2);
  bellSave(other.bell).reset?.();
  expect(other.bell.brooder.met).toBe(0);
});
