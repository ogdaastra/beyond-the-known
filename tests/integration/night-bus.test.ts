import { readdirSync, readFileSync } from 'node:fs';
import { MathUtils, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { FIXED_TIMESTEP_SECONDS, entityId, type InputAction, type Vec3 } from '../../src/contracts';
import { TypedEventBus } from '../../src/core';
import { createRapierPhysics } from '../../src/physics';
import { FirstPersonController } from '../../src/player';
import { Back } from '../../src/player/back';
import { Hitch } from '../../src/player/hitch';
import { breathing } from '../../src/riders-air';
import { Round, type Point } from '../../src/wildlife/round';
import { Temper } from '../../src/wildlife/temper';
import { girth } from '../../src/wildlife/bodies';
import { Colossus } from '../../src/wildlife/colossus';
import { Itinerary } from '../../src/wildlife/itinerary';
import type { Sea } from '../../src/wildlife/sea';
import { bedAt, creatures, lay, stage } from './sea-stage';

const STEP = 0.2;
/** Metres over the ground to the nearest wreck, piece of gear or store of anything. */
const riches = ['fragments', 'salvage'].flatMap((dir) =>
  readdirSync(`content/${dir}`).flatMap((name) => {
    const all = JSON.parse(readFileSync(`content/${dir}/${name}`, 'utf8')) as {
      readonly at?: readonly [number, number];
      readonly pieces?: readonly { readonly at: Point }[];
    }[];
    return all.flatMap(({ at, pieces = [] }) => [
      ...(at ? [at] : []),
      ...pieces.map((piece) => [piece.at[0], piece.at[2]] as const),
    ]);
  }),
);
const rich = ([x, , z]: readonly [number, number, number]) =>
  Math.min(...riches.map(([a, b]) => Math.hypot(a - x, b - z)));
const way = new Round(creatures.find(({ habit }) => habit === 'roams')?.round ?? []);

/** Somebody in the water on its way, `ahead` metres before it comes. */
async function waiting(ahead = 80) {
  const at: Point = [0, 0, 0];
  const here = await stage([...way.sample(40 + ahead, at)] as Point, 40 / 1.3, 60);
  const news: number[] = [];
  here.services.bus.on('wildlife:alarm', ({ metres }) => news.push(metres));
  const run = (seconds: number, each: () => void = () => undefined) => {
    for (let t = 0; t < seconds; t += STEP) {
      here.step(STEP);
      each();
    }
  };
  const said = (name: string) => here.heard.filter((one) => one.name.startsWith(name)).length;
  return { ...here, run, said, news };
}

it('comes to a stranger without its lights, and roars', async () => {
  const { living, run, said, news } = await waiting();
  const { giants } = living;
  let frightful = 0;
  run(60, () => {
    const [one] = living.looming;
    if ((giants[0]?.far ?? 99) < 30) frightful = Math.max(frightful, one?.strange ?? 0);
  });
  expect(frightful).toBe(1);
  expect(said('giant_roar')).toBe(1);
  expect(said('giant_hello')).toBe(0);
  expect(news).toContain(54);
});

it('says hello to an old friend, and nobody has to hide from it', async () => {
  const { living, run, said, news } = await waiting();
  living.regular.suppose(true, 90_000);
  run(60);
  expect(said('giant_roar')).toBe(0);
  expect(said('giant_hello')).toBe(1);
  expect(Math.max(0, ...news)).toBeLessThan(20);
  expect(living.meeting).toBe('friend');
});

it('lets nothing hurt whoever it carries', async () => {
  const { living, run, said, news } = await waiting();
  run(75);
  const before = news.length;
  const nature = {
    notices: 16,
    ground: 9,
    warns: 5,
    signs: [1, 2, 3],
    tries: 2,
    reach: 2,
    rests: 40,
  };
  const [mount] = living.mounts;
  if (!mount) throw new Error('Nobody can hold on to it');
  const { visitor } = living.sea;
  const at: Point = [visitor.position[0] + 4, visitor.position[1], visitor.position[2]];
  const meet = (guard: typeof visitor.guard) => {
    const temper = new Temper(nature);
    const acts = new Set<string>();
    visitor.guard = guard ?? null;
    for (let t = 0; t < 14; t += STEP) {
      temper.update(living.sea, STEP, at, at);
      if (temper.act) acts.add(temper.act);
    }
    return { acts, temper };
  };
  // Anybody else is warned, and then struck at.
  expect(meet(null).acts).toContain('rush');
  const { acts, temper } = meet(living.ward);
  expect(acts).toEqual(new Set(['sign']));
  expect(temper.mood).toBe('spent');
  expect(said('giant_ward')).toBe(1);
  expect(news.slice(before)).toContain(54);
});

it('has holes for air on the part of its back that somebody can hold on to', async () => {
  const { living } = await waiting();
  const [mount] = living.mounts;
  if (!mount) throw new Error('Nobody can hold on to it');
  const back = new Back(mount.skin(), mount.back);
  const { fore, aft, wide } = mount.back;
  expect(mount.air?.length).toBe(12);
  for (const [x, y, z] of mount.air ?? []) {
    expect(Math.abs(x)).toBeLessThan(wide);
    expect(z).toBeLessThan(fore);
    expect(z).toBeGreaterThan(aft);
    // Its rim stands up out of the skin, and the hole goes down in the middle.
    expect(y - (back.height(x, z) ?? 0)).toBeGreaterThan(0.05);
    const rim = Math.max(...[0.12, 0.16, 0.2, 0.24].map((far) => back.height(x + far, z) ?? 0));
    expect(Math.abs(y - rim)).toBeLessThan(0.08);
  }
  // Somebody can still pull themselves along the middle of it, all the way.
  for (let z = fore - 0.3; z > aft; z -= 0.2) expect(back.flat(0, z)).toBe(true);
  // All of them breathe out by turns.
  const hard = (mount.air ?? []).map(([, , z]) => breathing(2, z));
  expect(Math.max(...hard) - Math.min(...hard)).toBeGreaterThan(0.4);
});

const kind = creatures.find(({ habit }) => habit === 'roams');
const deeper = kind?.deeper ?? [];

it('goes deeper for a deeper suit, and never deeper than that', async () => {
  expect(deeper.map(({ rated }) => rated)).toEqual([50, 140, 330]);
  for (const { rated, round, stops } of deeper) {
    const course = new Round(round);
    const at: Point = [0, 0, 0];
    let [low, least, steep, was] = [0, Infinity, 0, course.sample(-2, [0, 0, 0])[1]];
    for (let s = 0; s < course.length; s += 60) await lay([...course.sample(s, at)] as Point, 45);
    for (let s = 0; s < course.length; s += 2) {
      course.sample(s, at);
      low = Math.min(low, at[1]);
      steep = Math.max(steep, Math.abs(at[1] - was) / 2);
      was = at[1];
      // The bed under its body and its flippers. Where there is none, it is further down than that.
      for (let i = 0; i < 9; i++) {
        const far = i ? 6 : 0;
        const [x, z] = [at[0] + far * Math.sin(i * 0.785), at[2] + far * Math.cos(i * 0.785)];
        const bed = bedAt(x, z);
        if (bed !== null) least = Math.min(least, at[1] - bed);
      }
    }
    // Whoever lies on its back is above its middle, and their suit has nothing to say about it.
    expect(low, `${rated} m`).toBeGreaterThan(-(rated - 8));
    expect(low, `${rated} m`).toBeLessThan(-0.55 * rated);
    expect(least, `${rated} m`).toBeGreaterThan(1.8);
    expect(steep, `${rated} m`).toBeLessThan(0.75);
    // It comes by where they first met it, and where it takes its time there is something to be had.
    const near = (to: readonly number[]) =>
      Math.min(...round.map(([x, , z]) => Math.hypot(x - (to[0] ?? 0), z - (to[2] ?? 0))));
    expect(near(way.sample(40, at))).toBeLessThan(12);
    for (const stop of stops) expect(rich(stop), stop.join()).toBeLessThan(40);
  }
}, 20_000);

it('takes its time where there is something, and is where the hour says', () => {
  for (const { round, stops } of deeper) {
    const trip = new Itinerary(round, stops);
    let [fast, before] = [0, 0];
    for (let t = 0; t < trip.lasts; t += 5) {
      const s = trip.along(t);
      expect(s).toBeGreaterThanOrEqual(before);
      fast = Math.max(fast, trip.pace(t));
      before = s;
    }
    expect(fast).toBeGreaterThan(3);
    expect(fast).toBeLessThan(3.6);
    expect(trip.lasts / 60).toBeLessThan(25);
    expect(trip.along(trip.lasts + 100)).toBeCloseTo(trip.along(100), 3);
  }
});

it('changes over to another round only where nobody sees it', () => {
  const [short, long] = [
    new Itinerary(kind?.round ?? []),
    new Itinerary(deeper[2]?.round ?? [], []),
  ];
  const eye: Point = short.round.sample(short.along(400), [0, 0, 0]);
  const one = new Colossus(short, 0);
  const sea = {
    visitor: { position: eye },
    walls: { version: 0, unseen: 0, bend: () => null },
    floor: () => null,
    stir: () => undefined,
  } as unknown as Sea;
  one.update(sea, 1, 380);
  one.takes(long);
  let was = [...one.whereabouts] as Point;
  let changed = 0;
  for (let hour = 381; hour < 3000; hour++) {
    one.update(sea, 1, hour);
    const now = one.whereabouts;
    if (Math.hypot(now[0] - was[0], now[1] - was[1], now[2] - was[2]) > 8) {
      changed++;
      for (const at of [was, now])
        expect(Math.hypot(at[0] - eye[0], at[2] - eye[2])).toBeGreaterThan(165);
    }
    was = [...now] as Point;
  }
  expect(changed).toBe(1);
});

/** Somebody with hands and lungs in real physics, `at` metres to its left, over it and ahead. */
async function swimmer([left, over, ahead]: Point, fast = 1) {
  const here = await waiting(10);
  Object.assign(globalThis, { window: { innerHeight: 720, performance } });
  const { living, camera } = here;
  here.step(STEP);
  const [mount] = living.mounts;
  const [giant] = living.giants;
  if (!mount || !giant) throw new Error('It is not there');
  const start: Point = [0, 0, 0];
  const middle: Point = [0, 0, 0];
  mount.place(left, over, ahead, start);
  mount.place(0, 0, Math.min(0, ahead), middle);
  const physics = await createRapierPhysics();
  const held = new Set<InputAction>();
  const bus = new TypedEventBus();
  const clock = { frame: 0, elapsed: 0, paused: false };
  /** The sea is as high as it takes for all of it to be under water. */
  const surfaceY = start[1] + 2;
  const services = {
    ...{ clock, bus, physics },
    render: { camera, raiseSea: () => undefined },
    world: {
      heightAt: () => -500,
      spawnPoint: () => start,
      setFocus: () => undefined,
      sampleWater: (at: Vec3) => {
        const current: Point = [0, 0, 0];
        const depth = Math.max(0, surfaceY - at[1]);
        giant.wash(at, current);
        return { submerged: depth > 0, depth, surfaceY, current };
      },
    },
    input: {
      isDown: (key: InputAction) => held.has(key),
      amount: (key: InputAction) => Number(held.has(key)),
      wasPressed: () => false,
      lookDelta: () => [0, 0] as const,
    },
  };
  let nearest = Infinity;
  const turned = { yaw: 0, pitch: 0 };
  const player: FirstPersonController = new FirstPersonController({
    clings: (now) => hitch.drawn(now),
    inAirStream: () => !!hitch.carrier?.air,
    suit: () => ({ airCapacity: 1, swimSpeed: fast, runSpeed: 1 }),
    fends: (at, room, out) => mount.fends?.(at, room, out) ?? false,
  });
  const hitch: Hitch = new Hitch({
    mounts: () => living.mounts,
    movement: () => player.movementMode,
    ...{ busy: () => false, needed: () => [false, false] as const },
    ...{ still: () => false, share: () => 1, offer: () => () => undefined },
    turn: (yaw, pitch) => {
      turned.yaw += yaw;
      turned.pitch += pitch;
    },
    fling: (velocity) => {
      player.fling(velocity);
    },
  });
  player.init(services);
  hitch.init(services as never);
  const [dx, dy, dz] = [0, 1, 2].map((k) => (middle[k] ?? 0) - (start[k] ?? 0)) as Point;
  const provider = player.saveProvider();
  provider.restore({
    ...provider.capture(),
    position: [start[0], start[1] - 1.62, start[2]],
    mode: 'diving',
    yaw: Math.atan2(-dx, -dz),
    pitch: Math.atan2(dy, Math.hypot(dx, dz)),
  });
  const at: Point = [0, 0, 0];
  const dt = FIXED_TIMESTEP_SECONDS;
  const run = (seconds: number, ...keys: InputAction[]) => {
    held.clear();
    for (const key of keys) held.add(key);
    for (let t = 0; t < seconds; t += dt) {
      clock.frame++;
      clock.elapsed += dt;
      here.step(dt);
      player.fixedUpdate(dt);
      hitch.fixedUpdate();
      player.update(dt, 1);
      hitch.update(dt);
      physics.step(dt);
      for (let z = -2; z > -30; z -= 0.5) {
        mount.place(0, 0, z, at);
        const [half] = girth(z);
        const gap = camera.position.distanceTo(new Vector3(...at)) - 0.8 * half;
        nearest = Math.min(nearest, gap);
      }
    }
  };
  return {
    ...{ run, player, hitch, mount },
    grab: () => {
      run(dt);
      bus.emit('interaction:performed', {
        ...{ target: entityId('test'), verb: 'cling' },
      } as never);
      run(1.5);
    },
    nearest: () => nearest,
    end: () => {
      physics.dispose();
    },
  };
}

it('gives air to whoever holds on under water, for as long as they do', async () => {
  const { run, grab, player, hitch, end } = await swimmer([0, 4.5, -8]);
  run(6);
  const before = player.air;
  expect(before).toBeLessThan(0.95);
  grab();
  expect(hitch.carrier).not.toBeNull();
  run(6);
  expect(player.air).toBe(1);
  let least = 1;
  for (let i = 0; i < 90; i++) {
    run(1);
    least = Math.min(least, player.air);
  }
  expect(hitch.carrier).not.toBeNull();
  expect(least).toBe(1);
  end();
}, 30_000);

it.each([
  ['its side', [7, 0, -8], []],
  ['its back', [0, 5, -9], ['swim_down']],
  ['its belly', [0, -5, -9], ['swim_up']],
  ['its nose', [0, 0, 9], []],
] as const)(
  'lets nobody into its body from %s, however fast',
  async (_where, from, keys) => {
    // Far faster than any current that it makes could hold off.
    const { run, nearest, end } = await swimmer([...from], 5);
    run(8, 'move_forward', ...keys);
    expect(nearest()).toBeGreaterThan(0);
    end();
  },
  20_000,
);

it('is solid down to its flippers, for a swimmer and for a hull', async () => {
  const { run, mount, end } = await swimmer([0, 9, -8]);
  const at: Point = [0, 0, 0];
  const out: Point = [0, 0, 0];
  for (const room of [0.45, 1.5]) {
    for (let z = -1; z > -30; z -= 1)
      for (const lean of [-0.9, -0.4, 0, 0.4, 0.9]) {
        const [half, high] = girth(z);
        mount.place(lean * half, 0.8 * high * Math.sqrt(1 - lean * lean), z, at);
        expect(mount.fends?.(at, room, out)).toBe(true);
        // One step is enough to be out of it.
        const next = at.map((v, k) => v + (out[k] ?? 0) * 1.02) as Point;
        if (mount.fends?.(next, room, out)) expect(Math.hypot(...out)).toBeLessThan(1.2 * room);
      }
    mount.place(0, 9, -8, at);
    expect(mount.fends?.(at, room, out)).toBe(false);
  }
  // Every flipper as `trail` in skin.ts has it drawn, at eight moments of its stroke.
  const skin = mount.skin();
  const [rest, limb] = ['position', 'limb'].map((name) => skin.getAttribute(name));
  const down = (beat: number) => Math.cos(beat + 0.5 * (1 - Math.cos(beat)));
  const up = (beat: number) => Math.max(0, -Math.sin(beat + 0.5 * (1 - Math.cos(beat))));
  const missed: string[] = [];
  let points = 0;
  for (let moment = 0; moment < 8; moment++) {
    run(0.75);
    for (let i = 0; rest && limb && i < rest.count; i += 7) {
      const [x, y, z, t] = [rest.getX(i), rest.getY(i), rest.getZ(i), limb.getX(i)];
      if (t < 0.15 || z < -32) continue;
      const row = mount.beat - 0.6 * limb.getY(i) + 0.1 * z;
      const root = 0.2 * down(row) - 0.08;
      const lean = root + (0.68 * down(row - 0.9) - 0.2 - root) * t;
      const from = 2.05 - 0.8 * MathUtils.smoothstep(-z, 12, 22);
      const part = 0.5 * (lean - root);
      const far = (Math.abs(x) - from) * (1 - (part * part) / 6);
      const across = from + far * Math.cos(root + part) - (y + 0.7) * Math.sin(lean);
      const high = -0.7 + far * Math.sin(root + part) + (y + 0.7) * Math.cos(lean);
      const back = z + t * (0.75 * up(row) - 0.3 - 0.35 * down(row));
      mount.place(Math.sign(x) * across, high, back, at);
      points++;
      if (!mount.fends?.(at, 0.3, out)) missed.push([x, y, z, t].map((v) => v.toFixed(1)).join());
    }
  }
  expect(points).toBeGreaterThan(300);
  expect(missed).toEqual([]);
  end();
});
