import { PerspectiveCamera } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import {
  FIXED_TIMESTEP_SECONDS as dt,
  type ColliderDesc,
  type InputAction,
  type MovementMode,
  type Vec3,
} from '../../src/contracts';
import { TypedEventBus } from '../../src/core';
import { createRapierPhysics, type RapierPhysics } from '../../src/physics';
import { FirstPersonController } from '../../src/player';
import type { ControllerOptions } from '../../src/player/first-person-controller';
import { tossAt } from '../../src/world/wind';
import type { HandDrive } from '../../src/player/tow';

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
  toss?: ControllerOptions['toss'],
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
    ...(toss && { toss }),
  });
  player.init({
    clock,
    bus,
    physics,
    render: { camera },
    world: {
      heightAt: () => -50,
      spawnPoint: () => start,
      setFocus: () => undefined,
      sampleWater: ([x, y]) => {
        const dry = pocket && x > pocket[0] && x < pocket[1];
        const submerged = y < 0 && !dry;
        return {
          submerged,
          depth: submerged ? -y : 0,
          surfaceY: dry ? null : 0,
          current,
        };
      },
    },
    input: {
      isDown: (a) => held.has(a),
      amount: (a) => Number(held.has(a)),
      wasPressed: () => false,
      lookDelta: () => [0, 0],
    },
  });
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
      player.fixedUpdate(dt);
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
  /** Lying still in one, after swimming down for so many seconds. No longer than a breath lasts. */
  const storm = async (down: number) => {
    let seconds = 0;
    const { advance, camera, player } = await sea(
      [box([-60, -41, -60], [60, -40, 60])],
      [0, -2.2, 0],
      null,
      undefined,
      null,
      (at, depth, out) => tossAt(1, (seconds += dt), at, [1, 0], depth, out),
    );
    if (down) advance(down, 'swim_down');
    advance(1);
    let [far, own, lean] = [0, 0, 0];
    const { x, y, z } = camera.position;
    for (let i = 0; i < 24; i++) {
      advance(0.5);
      const { position, rotation } = camera;
      far = Math.max(far, Math.hypot(position.x - x, position.y - y, position.z - z));
      own = Math.max(own, Math.abs(player.climb));
      lean = Math.max(lean, Math.abs(rotation.z));
    }
    return { far, own, lean, depth: -y };
  };

  it('throw somebody about at the surface, and leave them alone once they dive', async () => {
    const [up, below] = [await storm(0), await storm(7)];
    expect(up.far).toBeGreaterThan(0.8);
    expect(up.far).toBeLessThan(6);
    // Being thrown is not climbing, so it can't give anybody the bends.
    expect(up.own).toBeLessThan(0.05);
    expect(below.depth).toBeGreaterThan(14);
    expect(below.far).toBeLessThan(0.25);
    expect(below.lean).toBeLessThan(0.1 * up.lean);
  });
});
