import { Mesh, PerspectiveCamera, Scene, Vector3, type Object3D } from 'three';
import { expect, it, vi } from 'vitest';
import {
  entityId,
  type GameEventMap,
  type InputAction,
  type MovementMode,
  type Vec3,
} from '../contracts';
import { TypedEventBus } from '../core/event-bus';
import { makeFieldKit } from './field-kit';
import { FirstPersonKit, type HandWork } from './first-person-kit';

const FRAME = 1 / 60;

function mount(createKit?: typeof makeFieldKit) {
  const scene = new Scene(),
    foreground = new Scene(),
    camera = new PerspectiveCamera(75, 16 / 9);
  camera.rotation.order = 'YXZ';
  const held = new Set<InputAction>();
  const bus = new TypedEventBus<GameEventMap>();
  const state = {
    mode: 'walking' as MovementMode,
    reduced: false,
    focused: false,
    paused: false,
    elapsed: 0,
    work: { stroke: null, tool: null } as HandWork,
    own: {
      velocity: [0, 0, 0] as Vec3,
      wish: [0, 0, 0] as Vec3,
      turn: 0.72,
      edge: null as Vec3 | null,
    },
    feet: [0, 0, 0] as [number, number, number],
    solid: null as Vec3 | null,
  };
  const kit = new FirstPersonKit({
    movement: () => state.mode,
    reducedMotion: () => state.reduced,
    own: () => ({ motion: state.own, feet: state.feet }),
    scanInFocus: () => state.focused,
    work: () => state.work,
    ...(createKit && { createKit }),
  });
  camera.position.y = 1.62;
  const services = {
    bus,
    clock: state,
    input: { isDown: (key: InputAction) => held.has(key), wasPressed: () => false },
    physics: {
      raycast: () =>
        state.solid && {
          point: state.solid,
          normal: [0, 0, 1],
          distance: 1,
          group: 'static',
          entity: null,
        },
    },
    render: {
      camera,
      add: (object: Object3D, layer: string) =>
        (layer === 'viewmodel' ? foreground : scene).add(object),
      remove: (object: Object3D) => object.removeFromParent(),
    },
  };
  kit.init(services as unknown as Parameters<FirstPersonKit['init']>[0]);
  const part = (name: string) => {
    const object = scene.getObjectByName(name) ?? foreground.getObjectByName(name);
    if (!object) throw new Error('Missing ' + name);
    return object;
  };
  const at = (name: string) => {
    foreground.updateMatrixWorld(true);
    return part(name).getWorldPosition(new Vector3());
  };
  /** Frames for that long, with something to do before each of them. */
  const run = (seconds: number, each?: (time: number) => void) => {
    for (let i = 0; i < Math.round(seconds / FRAME); i++) {
      state.elapsed += FRAME;
      each?.(i * FRAME);
      kit.update(FRAME);
    }
  };
  const shown = (name: string) => {
    let one = foreground.getObjectByName(name) ?? null;
    if (!one) return false;
    for (; one; one = one.parent) if (!one.visible) return false;
    return true;
  };
  return { kit, bus, held, state, camera, scene, foreground, part, at, run, shown };
}

it('keeps every hand still with reduced motion, whatever they do', () => {
  const { state, camera, at, run, bus } = mount();
  state.reduced = true;
  run(0.1);
  const hands = [at('left-hand'), at('right-hand')];
  bus.emit('interaction:performed', { target: entityId('a_thing'), verb: 'use' });
  run(0.6, () => (camera.position.z -= 0.05));
  for (const [i, name] of ['left-hand', 'right-hand'].entries())
    expect(at(name).distanceTo(hands[i] ?? new Vector3())).toBeLessThan(1e-6);
});

it('swings each arm with the other foot, and stops with the clock', () => {
  const { state, camera, at, run, kit } = mount();
  run(1);
  const [ahead, behind] = [
    { left: 0, right: 0 },
    { left: -9, right: -9 },
  ];
  const swings: [number, number][] = [];
  run(2, () => {
    camera.position.z -= 3.4 * FRAME;
    const [left, right] = [at('left-hand').z, at('right-hand').z];
    ahead.left = Math.min(ahead.left, left);
    behind.left = Math.max(behind.left, left);
    ahead.right = Math.min(ahead.right, right);
    behind.right = Math.max(behind.right, right);
    swings.push([left, right]);
  });
  const [midLeft, midRight] = [0, 1].map(
    (i) => swings.reduce((sum, one) => sum + (one[i] ?? 0), 0) / swings.length,
  ) as [number, number];
  // One is ahead while the other is behind.
  const across = swings.reduce((sum, [l, r]) => sum + (l - midLeft) * (r - midRight), 0);
  expect(behind.left - ahead.left).toBeGreaterThan(0.06);
  expect(behind.right - ahead.right).toBeGreaterThan(0.02);
  expect(across).toBeLessThan(0);
  // Steps are counted, for whoever wants to hear them.
  expect(kit.motion.steps).toBeGreaterThanOrEqual(4);
  expect(kit.motion.steps).toBeLessThanOrEqual(7);

  const left = at('left-hand');
  state.paused = true;
  for (let i = 0; i < 20; i++) kit.update(FRAME);
  expect(at('left-hand').distanceTo(left)).toBeLessThan(1e-3);
});

it('swims with both arms, and gets the tool out again after it', () => {
  const { state, camera, at, run, shown, kit } = mount();
  state.mode = 'diving';
  run(1.5);
  expect(shown('held-scanner')).toBe(true);
  const swim = () => {
    state.own.wish = [0, 0, -1];
    state.own.turn += FRAME / 1.4;
    camera.position.z -= 2.4 * FRAME;
  };
  run(1.4, swim);
  expect(shown('held-scanner')).toBe(false);
  const seen = { near: 9, far: 0, wide: 0, apart: 0 };
  run(2.8, () => {
    swim();
    const [left, right] = [at('left-hand'), at('right-hand')];
    seen.near = Math.min(seen.near, -left.z);
    seen.far = Math.max(seen.far, -left.z);
    seen.wide = Math.max(seen.wide, right.x - left.x);
    seen.apart = Math.max(seen.apart, Math.abs(left.z - right.z), Math.abs(left.x + right.x));
  });
  // Out ahead, wide and back in, and one arm does what the other does.
  expect(seen.far - seen.near).toBeGreaterThan(0.2);
  expect(seen.wide).toBeGreaterThan(0.45);
  expect(seen.apart).toBeLessThan(0.05);
  expect(kit.motion.pulls).toBeGreaterThanOrEqual(2);
  state.own.wish = [0, 0, 0];
  run(2.5);
  expect(shown('held-scanner')).toBe(true);
});

it('keeps a hand on its hold while they climb past it', () => {
  const { state, camera, at, run, shown } = mount();
  state.mode = 'climbing';
  run(0.6);
  let [still, moved] = [0, 0];
  const before = at('left-hand').y;
  let last = before;
  run(1.2, () => {
    camera.position.y += 1.7 * FRAME;
    state.feet[1] += 1.7 * FRAME;
    const now = at('left-hand').y;
    // In the world a hand is either on the wall, or on its way up.
    const rise = (now - last + 1.7 * FRAME) / FRAME;
    if (Math.abs(rise) < 0.6) still++;
    else if (rise > 2) moved++;
    last = now;
  });
  expect(still).toBeGreaterThan(30);
  expect(moved).toBeGreaterThan(6);
  expect(shown('held-scanner')).toBe(false);
});

it('puts a finger on the thing that they use, wherever that is in the view', () => {
  for (const x of [-0.25, 0.25]) {
    const { state, bus, at, run, kit } = mount();
    run(0.5);
    const rest = at('left-hand');
    state.solid = [x, 1.62, -1.2];
    bus.emit('interaction:performed', { target: entityId('a_thing'), verb: 'use' });
    let nearest = 9;
    let reached = 0;
    run(0.5, () => {
      const hand = at('left-hand');
      reached = Math.max(reached, kit.motion.reach);
      nearest = Math.min(nearest, Math.abs(hand.x - x * 0.4));
    });
    expect(reached).toBeGreaterThan(0.8);
    expect(nearest).toBeLessThan(0.12);
    run(0.8);
    expect(at('left-hand').distanceTo(rest)).toBeLessThan(0.03);
    kit.dispose();
  }
});

it('takes hold of an edge with both hands', () => {
  const { state, at, run } = mount();
  state.own.edge = [0, 2, -0.7];
  state.mode = 'climbing';
  run(0.35);
  for (const name of ['left-hand', 'right-hand']) expect(at(name).y).toBeGreaterThan(0.25);
  expect(at('right-hand').x - at('left-hand').x).toBeCloseTo(0.4, 1);
});

it('raises the tool that is asked for, and holds it steady at a run', () => {
  const { state, held, camera, at, run, shown } = mount();
  run(0.5);
  expect([shown('held-scanner'), shown('held-receiver')]).toEqual([true, false]);
  const low = at('right-hand').y;
  state.focused = true;
  run(0.6);
  const ready = at('right-hand').y;
  expect(ready).toBeGreaterThan(low + 0.05);
  held.add('scan');
  run(0.8);
  const up = at('right-hand');
  expect(up.y).toBeGreaterThan(ready + 0.08);
  run(1, () => {
    camera.position.z -= 5 * FRAME;
    expect(at('right-hand').distanceTo(up)).toBeLessThan(0.006);
  });
  held.clear();
  held.add('use_equipment');
  run(0.8);
  expect([shown('held-scanner'), shown('held-receiver')]).toEqual([false, true]);
  held.clear();
  state.focused = false;
  run(1);
  expect(shown('held-scanner')).toBe(true);
  expect(at('right-hand').y).toBeCloseTo(low, 1);
});

it('holds a tool against the work with both hands, and pulls with a bare one', () => {
  const { state, at, run, shown } = mount();
  const tool = new Mesh();
  tool.name = 'arc-cutter';
  state.work = { stroke: 0.3, tool, style: 'steady' };
  run(1);
  expect(shown('arc-cutter')).toBe(true);
  expect(at('left-hand').distanceTo(at('right-hand'))).toBeLessThan(0.2);
  state.work = { stroke: 0.3, tool: null, style: 'pull' };
  run(1);
  expect(at('left-hand').z).toBeLessThan(-0.5);
  expect(at('right-hand').x).toBeGreaterThan(0.25);
});

it('shows the suit to somebody who looks down, with a foot that stays where it stands', () => {
  const { part, camera, run, state, scene } = mount();
  const body = part('suit').parent;
  if (!body) throw new Error('No body');
  run(0.1);
  expect(body.visible).toBe(false);
  camera.rotation.set(-1.4, 0.7, 0);
  run(0.1);
  expect(body.visible).toBe(true);
  expect(body.rotation.x).toBeCloseTo(0);
  expect(body.rotation.y).toBeCloseTo(0.7);
  // Whoever walks leaves each foot behind for a part of the step.
  const [foot] = scene.getObjectsByProperty('name', 'left-foot');
  if (!foot) throw new Error('No foot');
  let still = 0;
  const last = new Vector3();
  const now = new Vector3();
  run(2, () => {
    camera.position.x -= Math.sin(0.7) * 3 * FRAME;
    camera.position.z -= Math.cos(0.7) * 3 * FRAME;
    scene.updateMatrixWorld(true);
    foot.getWorldPosition(now);
    if (now.distanceTo(last) < 0.6 * FRAME) still++;
    last.copy(now);
  });
  expect(still).toBeGreaterThan(20);
  state.mode = 'piloting';
  run(0.6);
  expect(body.visible).toBe(false);
});

it('releases shared resources once', () => {
  const { kit, scene, foreground, part } = mount();
  const released = vi.fn();
  for (const name of ['suit', 'held-scanner']) {
    const mesh = part(name);
    if (!(mesh instanceof Mesh)) throw new Error('Not a mesh');
    (mesh as Mesh).geometry.addEventListener('dispose', released);
  }
  kit.dispose();
  kit.dispose();
  expect(scene.children).toHaveLength(0);
  expect(foreground.children).toHaveLength(0);
  expect(released).toHaveBeenCalledTimes(2);
});

it('delegates cleanup to the injected kit after detaching it', () => {
  const model = makeFieldKit();
  const dispose = vi.fn(() => {
    expect(model.root.parent).toBeNull();
    model.dispose();
  });
  const { kit, scene } = mount(() => ({ ...model, dispose }));
  expect(scene.children).toEqual([model.root]);
  kit.dispose();
  kit.dispose();
  expect(dispose).toHaveBeenCalledOnce();
});

it('keeps a metre-scale foreground independent of world pitch, zoom and nearby walls', () => {
  const { kit, state, scene, foreground, camera, at } = mount();
  state.reduced = true;
  kit.update(FRAME);
  const initial = at('held-scanner');
  camera.position.set(4, 2, -9);
  camera.rotation.x = -1.4;
  camera.fov = 95;
  kit.update(FRAME);
  expect(scene.getObjectByName('suit')).toBeDefined();
  expect(scene.getObjectByName('held-scanner')).toBeUndefined();
  expect(foreground.getObjectByName('suit')).toBeUndefined();
  expect(at('held-scanner').distanceTo(initial)).toBeLessThan(1e-6);
  expect(initial.z).toBeLessThan(-0.45);
});
