import { gzipSync } from 'node:zlib';
import { PerspectiveCamera } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  FIXED_TIMESTEP_SECONDS as dt,
  type ColliderDesc,
  type GameServices,
  type InputAction,
  type MovementMode,
  type Vec3,
} from '../../src/contracts';
import { CHART, SEAWARD, TypedEventBus } from '../../src/core';
import { createRapierPhysics, type RapierPhysics } from '../../src/physics';
import { FirstPersonController } from '../../src/player';
import type { HandDrive } from '../../src/player/tow';
import { StormSea } from '../../src/storm-sea';
import type { Sky } from '../../src/world/sky';

/** Air to breathe under the sea: from one X to another, over a floor. */
type Pocket = readonly [from: number, to: number];

const open: RapierPhysics[] = [];
afterEach(() => {
  for (const physics of open.splice(0)) physics.dispose();
});

const box = (from: Vec3, to: Vec3): ColliderDesc => ({
  group: 'terrain',
  position: [0, 1, 2].map((i) => ((from[i] ?? 0) + (to[i] ?? 0)) / 2) as unknown as Vec3,
  shape: {
    kind: 'box',
    halfExtents: [0, 1, 2].map((i) => ((to[i] ?? 0) - (from[i] ?? 0)) / 2) as unknown as Vec3,
  },
});
/** Ground that falls away towards +X, as steep as `drop` over its length. */
function slope(length: number, top: number, drop: number): ColliderDesc {
  const [a, b] = [top, top - drop];
  return {
    group: 'terrain',
    position: [0, 0, 0],
    shape: {
      kind: 'trimesh',
      vertices: Float32Array.of(0, a, -20, 0, a, 20, length, b, 20, length, b, -20),
      indices: Uint32Array.of(0, 1, 2, 0, 2, 3),
    },
  };
}

/** Somebody in real physics, with the sea up to 0, looking and swimming towards +X. */
async function sea(
  solids: readonly ColliderDesc[],
  start: Vec3,
  pocket: Pocket | null = null,
  drive?: () => HandDrive,
  current: Vec3 | null = null,
  storm?: StormSea,
  help: { readonly calmed?: number; readonly buoyant?: number; readonly homeward?: boolean } = {},
) {
  const physics = await createRapierPhysics();
  open.push(physics);
  for (const solid of solids) physics.addCollider(solid);
  const held = new Set<InputAction>();
  const camera = new PerspectiveCamera();
  const clock = { frame: 0, paused: false };
  const bus = new TypedEventBus();
  const modes: MovementMode[] = [];
  bus.on('player:movement-mode-changed', ({ mode }) => modes.push(mode));
  const player = new FirstPersonController({
    ...(drive && { drive }),
    ...(storm && { toss: storm.toss }),
    calmed: () => help.calmed ?? 1,
    buoyant: () => help.buoyant ?? 1,
  });
  const services = {
    clock,
    bus,
    physics,
    render: { camera, raiseSea: () => undefined },
    world: {
      heightAt: () => -50,
      spawnPoint: () => start,
      setFocus: () => undefined,
      sampleWater: ([x, y, z]: Vec3) => {
        const dry = pocket && x > pocket[0] && x < pocket[1];
        const surfaceY = storm?.waves.rise(x, z) ?? 0;
        const submerged = y < surfaceY && !dry;
        return {
          submerged,
          depth: submerged ? surfaceY - y : 0,
          surfaceY: dry ? null : surfaceY,
          current,
          homeward: !!help.homeward,
        };
      },
    },
    input: {
      isDown: (a: InputAction) => held.has(a),
      amount: (a: InputAction) => Number(held.has(a)),
      wasPressed: () => false,
      lookDelta: () => [0, 0] as const,
    },
  };
  player.init(services);
  if (storm) {
    storm.init(services as unknown as GameServices);
    await vi.waitFor(() => {
      expect(storm.waves.chart).not.toBeNull();
    });
  }
  const provider = player.saveProvider();
  const put = (position: Vec3, mode: MovementMode) => {
    const { pitch, land } = provider.capture();
    provider.restore({
      position: [...position],
      mode,
      yaw: -Math.PI / 2,
      pitch,
      land,
      crouched: false,
    });
  };
  put(start, start[1] < -0.85 ? 'diving' : 'walking');
  /** The furthest that the eye went in one step, up or down. */
  let jerk = 0;
  const advance = (seconds: number, ...keys: InputAction[]) => {
    held.clear();
    for (const key of keys) held.add(key);
    for (let i = 0; i < seconds / dt; i++) {
      const before = camera.position.y;
      storm?.fixedUpdate(dt);
      player.fixedUpdate(dt);
      storm?.update(dt, 1);
      player.update(dt, 1);
      physics.step(dt);
      clock.frame++;
      jerk = Math.max(jerk, Math.abs(camera.position.y - before));
    }
  };
  const feet = () => player.feet ?? [NaN, NaN, NaN];
  /** From the feet to the top of the head. */
  const tall = () => {
    const [x, y, z] = feet();
    const top = physics.raycast([x, y + 3, z], [0, -1, 0], 4, ['player']);
    return (top?.point[1] ?? NaN) - y;
  };
  return {
    advance,
    feet,
    tall,
    put,
    camera,
    modes,
    player,
    provider,
    physics,
    jerk: () => jerk,
  };
}

const idle = { run: () => undefined, stream: () => undefined };
const bed = box([-20, -11, -20], [60, -10, 20]);

describe('under water', () => {
  it('goes right down to the bed, lying flat', async () => {
    const { advance, camera, feet, tall, modes } = await sea([bed], [0, -4, 0]);
    expect(camera.position.y).toBeCloseTo(-4 + 1.62);
    advance(6, 'swim_down');
    expect(feet()[1]).toBeCloseTo(-10, 1);
    expect(camera.position.y).toBeLessThan(-9.45);
    expect(tall()).toBeCloseTo(0.66);
    expect(modes).toEqual([]);
  });

  it('swims on level where the bed falls away, instead of walking down it', async () => {
    const { advance, feet } = await sea([slope(40, -6, 12)], [2, -5, 0]);
    advance(3, 'swim_down');
    const [x, y] = feet();
    advance(4, 'move_forward');
    expect(feet()[0]).toBeGreaterThan(x + 9);
    expect(feet()[1]).toBeCloseTo(y, 1);
  });

  it('follows the bed up, however steep it is', async () => {
    // 60 degrees, which nobody can walk up.
    const { advance, feet } = await sea([slope(4, -12, -7)], [0.5, -10, 0]);
    advance(3, 'move_forward');
    expect(feet()[1]).toBeGreaterThan(-8);
  });

  it('gets through a gap that nobody could stand in', async () => {
    const shelf = box([4, -9.2, -20], [8, -3, 20]);
    const { advance, feet, tall } = await sea([bed, shelf], [0, -9, 0]);
    advance(2, 'swim_down');
    advance(6, 'move_forward');
    expect(feet()[0]).toBeGreaterThan(9);
    expect(tall()).toBeCloseTo(0.66);
  });
});

describe('water that turns the fans of a skimmer', () => {
  /** Speed through the water at the end, and how much of it was their own. */
  const past = async (
    keys: InputAction[],
    { solids = [bed], current = null as Vec3 | null, charge = 0 } = {},
  ) => {
    let seen = [NaN, NaN];
    const drive = (): HandDrive => ({
      speed: 5,
      handling: 1,
      charge,
      run: () => undefined,
      stream: (flow, own) => (seen = [flow, own]),
    });
    const { advance } = await sea(solids, [0, -5, 0], null, drive, current);
    advance(4, ...keys);
    return seen;
  };

  it('is as fast as they swim, and still when they are', async () => {
    const [flow, own] = await past(['move_forward']);
    expect(flow).toBeGreaterThan(2);
    expect(own).toBe(flow);
    expect(await past([])).toEqual([0, 0]);
  });

  it('is still against a wall, and in a current that carries them', async () => {
    const [flow] = await past(['move_forward'], { solids: [bed, box([2, -12, -20], [4, 2, 20])] });
    expect(flow).toBeLessThan(0.3);
    expect(await past([], { current: [1.5, 0, 0] })).toEqual([0, 0]);
    // Swimming hard to stay in one place is swimming.
    expect((await past(['move_forward'], { current: [-2.4, 0, 0] }))[0]).toBeGreaterThan(2);
  });

  it('is not their own work when the motors do it', async () => {
    const [flow, own] = await past(['move_forward', 'sprint'], { charge: 1 });
    expect(flow).toBeGreaterThan(4);
    expect(own).toBeLessThan(0.1);
  });
});

describe('help for swimmers', () => {
  const after = async (
    keys: InputAction[],
    current: Vec3 | null,
    help: { calmed?: number; buoyant?: number; homeward?: boolean },
    start = -8,
  ) => {
    const { advance, feet } = await sea(
      [bed],
      [0, start, 0],
      null,
      undefined,
      current,
      undefined,
      help,
    );
    advance(2, ...keys);
    return feet();
  };

  it('weakens a current against them, and never one that takes them along', async () => {
    const help = { calmed: 0.4 };
    const [usual] = await after(['move_forward'], [-3, 0, 0], {});
    const [helped] = await after(['move_forward'], [-3, 0, 0], help);
    expect(usual).toBeLessThan(0);
    expect(helped).toBeGreaterThan(1);
    const [along] = await after(['move_forward'], [3, 0, 0], {});
    expect((await after(['move_forward'], [3, 0, 0], help))[0]).toBeCloseTo(along, 1);
  });

  it('lets nobody past the end of the chart', async () => {
    const [usual] = await after(['move_forward'], [-9, 0, 0], {});
    const [helped] = await after(['move_forward'], [-9, 0, 0], { calmed: 0.4, homeward: true });
    expect(helped).toBeCloseTo(usual);
  });

  it('brings them up faster, and leaves the way down as it is', async () => {
    const help = { buoyant: 1.5 };
    // Far under the surface, where they would slow down again.
    const rise = async (keys: InputAction[], how: object) =>
      (await after(keys, null, how, -30))[1] + 30;
    expect((await rise(['swim_up'], help)) / (await rise(['swim_up'], {}))).toBeGreaterThan(1.35);
    expect(await rise(['swim_down'], help)).toBeCloseTo(await rise(['swim_down'], {}));
  });
});

describe('getting up', () => {
  it('walks in from a beach, swims, and stands up again on the way out', async () => {
    const { advance, feet, tall, modes, camera, jerk } = await sea(
      [box([-20, 0, -20], [0, 1, 20]), slope(30, 1, 6)],
      [-2, 1, 0],
    );
    advance(1);
    expect(tall()).toBeCloseTo(1.8);
    modes.length = 0;
    advance(6, 'move_forward');
    expect(tall()).toBeCloseTo(0.66);
    expect(camera.position.y).toBeCloseTo(0.22, 1);
    advance(8, 'move_back');
    expect(tall()).toBeCloseTo(1.8);
    expect(feet()[1]).toBeGreaterThan(-0.75);
    expect(camera.position.y).toBeCloseTo(feet()[1] + 1.62);
    // Once each way, with no going to and fro, and the eye never jumps.
    expect(modes).toEqual(['swimming', 'walking']);
    expect(jerk()).toBeLessThan(0.1);
  });

  it('is not held in the water by a skimmer at a steep shore', async () => {
    const drive = (): HandDrive => ({ speed: 5, handling: 1, charge: 1, ...idle });
    // Up towards +X, at 45, 50 and 55 degrees, looking level and down at it.
    for (const steep of [1, 1.2, 1.43])
      for (const pitch of [0, -0.25, -0.5]) {
        const bank = slope(8, -4, -8 * steep);
        const { advance, modes, provider, feet } = await sea([bank], [0.4, -1.45, 0], null, drive);
        provider.restore({ ...provider.parse(provider.capture()), pitch });
        advance(6, 'move_forward', 'sprint');
        expect(modes, `${String(steep)} ${String(pitch)} ${String(feet())}`).toContain('running');
      }
  });

  it('stands still at the depth where one becomes the other', async () => {
    const flat = (y: number) => box([-20, y - 1, -20], [20, y, 20]);
    for (const [depth, low] of [
      [0.7, false],
      [0.8, false],
      [0.9, true],
      [1.3, true],
    ] as const) {
      const { advance, tall, modes } = await sea([flat(-depth)], [0, -depth + 0.02, 0]);
      advance(1);
      modes.length = 0;
      advance(3);
      expect(modes, String(depth)).toEqual([]);
      expect(tall(), String(depth)).toBeCloseTo(low ? 0.66 : 1.8);
    }
  });

  it('goes under a low roof into the shallows, and gets back out again', async () => {
    // A way in with 0.7 m of water to swim in, and beyond it room to stand in half a metre.
    const solids = [
      box([-20, -4, -20], [4, -3, 20]),
      box([4, -4, -20], [9, -0.8, 20]),
      box([4, -0.1, -20], [8, 3, 20]),
      box([9, -4, -20], [16, -0.5, 20]),
    ];
    const { advance, feet, tall, player } = await sea(solids, [0, -1.92, 0]);
    advance(4, 'move_forward');
    advance(2, 'move_forward', 'swim_up');
    expect(feet()[0]).toBeGreaterThan(9.5);
    expect(tall()).toBeCloseTo(1.8);
    expect(player.movementMode).toBe('walking');
    advance(12, 'move_back', 'swim_down');
    expect(feet()[0]).toBeLessThan(2);
    expect(player.movementMode).toBe('diving');
  });

  it('never swims into a dry gap that they could not get back through', async () => {
    const roof = box([5, -9.1, -20], [12, -3, 20]);
    const { advance, feet, player } = await sea([bed, roof], [0, -9.5, 0], [8, 20]);
    advance(2, 'swim_down');
    advance(6, 'move_forward');
    expect(feet()[0]).toBeCloseTo(8, 1);
    expect(player.movementMode).toBe('diving');
    advance(4, 'move_back');
    expect(feet()[0]).toBeLessThan(1);
  });

  it('crawls, crouches and then stands when the water drains away under low roofs', async () => {
    const roofs = [box([-5, -9.1, -20], [5, -3, 20]), box([5, -8.7, -20], [8, -3, 20])];
    const pocket: [number, number] = [90, 91];
    const { advance, feet, tall, player } = await sea([bed, ...roofs], [0, -9.95, 0], pocket);
    advance(1, 'swim_down');
    expect(tall()).toBeCloseTo(0.66);
    pocket[0] = -90;
    const seen: string[] = [];
    for (let i = 0; i < 900 && feet()[0] < 10; i++) {
      advance(dt, 'move_forward');
      const [x, y] = feet();
      const top = y + tall();
      expect(y).toBeGreaterThan(-10.001);
      if (x < 5) expect(top).toBeLessThan(-9.1);
      else if (x < 8) expect(top).toBeLessThan(-8.7);
      const now = `${player.movementMode} ${tall().toFixed(2)}`;
      if (seen.at(-1) !== now) seen.push(now);
    }
    expect(seen.filter((what) => !what.startsWith('airborne'))).toEqual([
      'crouching 0.66',
      'crouching 1.20',
      'walking 1.80',
    ]);
  });

  it('pulls themselves out over an edge, and is on their feet at the top', async () => {
    const bank = box([4, -10, -20], [20, 0.8, 20]);
    const { advance, feet, tall, player } = await sea([bed, bank], [2, -1.4, 0]);
    advance(4, 'move_forward', 'jump', 'swim_up');
    advance(0.5);
    expect(feet()[1]).toBeCloseTo(0.8, 1);
    expect(tall()).toBeCloseTo(1.8);
    expect(player.movementMode).toBe('walking');
  });
});

describe('saves', () => {
  it('comes back to the same place on the bed', async () => {
    // Under a shelf that is too low for anybody on their feet.
    const shelf = box([4, -9.2, -20], [30, -3, 20]);
    const { advance, provider, feet, tall, put, camera } = await sea([bed, shelf], [0, -9, 0]);
    advance(2, 'swim_down');
    advance(4, 'move_forward');
    expect(feet()[0]).toBeGreaterThan(6);
    const saved = provider.parse(JSON.parse(JSON.stringify(provider.capture())));
    const [at, eye] = [[...feet()], camera.position.y];
    expect(saved.low).toBe(true);
    put([2, -4, 0], 'diving');
    provider.restore(saved);
    expect(feet()).toEqual(at);
    expect(camera.position.y).toBeCloseTo(eye);
    expect(tall()).toBeCloseTo(0.66);
  });

  it('puts a swimmer from an older save where their eyes were', async () => {
    const { put, camera, feet, advance, provider } = await sea([bed], [20, -5, 0]);
    put([0, -10, 0], 'diving');
    expect(camera.position.y).toBeCloseTo(-8.38);
    advance(1);
    expect(camera.position.y).toBeCloseTo(-8.38);
    expect(feet()[1]).toBeCloseTo(-8.86);
    // Put down on dry land from the bed of the sea, they are on their feet.
    provider.restore({ ...provider.capture(), position: [0, 2, 0], mode: 'walking' });
    expect(camera.position.y).toBeCloseTo(3.62);
  });

  it('takes a swimmer who is put down where there is no room to stand', async () => {
    const roof = box([4, -8.9, -20], [8, -3, 20]);
    const { put, advance, feet, tall } = await sea([bed, roof], [0, -5, 0], [3, 20]);
    expect(tall()).toBeCloseTo(0.66);
    put([6, -10, 0], 'walking');
    expect(feet()).toEqual([6, -10, 0]);
    advance(0.5);
    expect(tall()).toBeCloseTo(0.66);
    advance(4, 'move_forward');
    expect(feet()[0]).toBeGreaterThan(9);
    expect(tall()).toBeCloseTo(1.8);
  });
});

describe('storm waves', () => {
  const deep = [box([-90, -41, -90], [90, -40, 90])];
  /** Open sea on every side, in the worst of a storm. */
  const chart = gzipSync(
    Uint8Array.from({ length: 2 * CHART.size ** 2 }, (_, i) => (i % 2 ? 0 : 255)),
  ).toString('base64');
  /** Somebody in it, with their head out. `down` is how many seconds they dive for first. */
  const storm = async ({ down = 0, still = false, solids = deep, sea: rough = 1 } = {}) => {
    const sky = { seconds: 2300, sea: rough, sheltered: false };
    const struck = vi.fn();
    const waves = new StormSea(
      sky as unknown as Sky,
      { still: () => still, lee: () => null, struck },
      `data:application/octet-stream;base64,${chart}`,
    );
    const swimmer = await sea(solids, [0, -1.4, 0], null, undefined, null, waves);
    const { advance, camera, player } = swimmer;
    /** How far their eye is over the water, or under it. */
    const over = () => {
      const { x, y, z } = camera.position;
      return y - waves.waves.rise(x, z);
    };
    const on = () => camera.position.x * SEAWARD[0] + camera.position.z * SEAWARD[1];
    const go = (seconds: number, each?: () => void, ...keys: InputAction[]) => {
      for (let i = 0; i < seconds / dt; i++) {
        sky.seconds += dt;
        advance(0.9 * dt, ...keys);
        each?.();
      }
    };
    go(4);
    if (down) go(down, undefined, 'swim_down');
    if (down) go(1);
    return { ...swimmer, struck, over, on, go, own: () => Math.abs(player.climb) };
  };

  it('lift whoever floats there with every crest, and keep their head out of the water', async () => {
    const { camera, go, jerk, over, own } = await storm();
    let [high, low, under, steps, most] = [-9, 9, 0, 0, 0];
    go(60, () => {
      high = Math.max(high, camera.position.y);
      low = Math.min(low, camera.position.y);
      most = Math.max(most, own());
      steps++;
      if (over() < 0) under++;
    });
    expect(high).toBeGreaterThan(1.3);
    expect(low).toBeLessThan(-0.9);
    // Under a breaker for a moment now and then, and not for long.
    expect(under / steps).toBeLessThan(0.15);
    expect(jerk()).toBeLessThan(0.16);
    // Being lifted is not climbing, so it can't give anybody the bends. Floating up again is slow.
    expect(high - low).toBeGreaterThan(2.6);
    expect(most).toBeLessThan(1.1);
  });

  it('throw them on where one breaks, and they come up again by themselves', async () => {
    const { go, on, over, struck } = await storm();
    let [thrown, buried, longest] = [0, 0, 0];
    let last = on();
    go(90, () => {
      thrown = Math.max(thrown, (on() - last) / dt);
      last = on();
      buried = over() < 0 ? buried + dt : 0;
      longest = Math.max(longest, buried);
    });
    expect(struck.mock.calls.length).toBeGreaterThan(1);
    expect(thrown).toBeGreaterThan(3.5);
    expect(longest).toBeLessThan(3);
  });

  it('leave them alone once they dive', async () => {
    const { camera, go, own, struck } = await storm({ down: 7 });
    const { x, y, z } = camera.position;
    expect(-y).toBeGreaterThan(14);
    let [far, most] = [0, 0];
    go(12, () => {
      const now = camera.position;
      far = Math.max(far, Math.hypot(now.x - x, now.y - y, now.z - z));
      most = Math.max(most, own());
    });
    expect(far).toBeLessThan(0.3);
    expect(most).toBeLessThan(0.05);
    expect(struck).not.toHaveBeenCalled();
  });

  it('never throw anybody against a rock, or hold them there', async () => {
    // A cliff right across the way that the waves go, four metres on.
    const [x, z] = SEAWARD.map((v) => v * 24);
    const cliff: ColliderDesc = {
      group: 'terrain',
      position: [x ?? 0, 0, z ?? 0],
      turn: Math.atan2(SEAWARD[0], SEAWARD[1]),
      shape: { kind: 'box', halfExtents: [80, 40, 20] },
    };
    const { feet, go, on } = await storm({ solids: [...deep, cliff] });
    let [closest, fastest, last] = [9, 0, on()];
    go(60, () => {
      closest = Math.min(closest, 4 - on());
      if (4 - on() < 1.2) fastest = Math.max(fastest, (on() - last) / dt);
      last = on();
    });
    // As near as their own width.
    expect(closest).toBeGreaterThan(0.29);
    // No faster than somebody walks. Out in the open it is more than twice that.
    expect(fastest).toBeLessThan(1.6);
    const [fx, , fz] = feet();
    go(6, undefined, SEAWARD[0] > 0 ? 'move_back' : 'move_forward');
    const [gx, , gz] = feet();
    expect(Math.hypot(gx - fx, gz - fz)).toBeGreaterThan(3);
  });

  it('are gentle for whoever asked for less motion, and gone in fair weather', async () => {
    const range = async (options: Parameters<typeof storm>[0]) => {
      const { camera, go } = await storm(options);
      let [high, low, lean] = [-9, 9, 0];
      go(30, () => {
        high = Math.max(high, camera.position.y);
        low = Math.min(low, camera.position.y);
        lean = Math.max(lean, Math.abs(camera.rotation.z));
      });
      return { tall: high - low, lean };
    };
    const [rough, gentle, fair] = await Promise.all([
      range({}),
      range({ still: true }),
      range({ sea: 0 }),
    ]);
    expect(gentle.tall).toBeLessThan(0.45 * rough.tall);
    expect(gentle.lean).toBeLessThan(0.45 * rough.lean);
    expect(fair.tall).toBeLessThan(0.02);
    expect(fair.lean).toBe(0);
  });
});
