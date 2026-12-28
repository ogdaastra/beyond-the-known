import {
  BufferGeometry,
  Material,
  Matrix3,
  Matrix4,
  Mesh,
  Object3D,
  PerspectiveCamera,
  Scene,
  Vector3,
  Vector4,
  type WebGLRenderer,
} from 'three';
import { expect, it, onTestFinished, vi } from 'vitest';
import {
  audioCueId,
  entityId,
  itemId,
  type GameEventMap,
  type Handles,
  type InputAction,
  type LitScreen,
  type MovementMode,
  type Vec3,
} from '../contracts';
import { TypedEventBus } from '../core/event-bus';
import type { Picture, Sheet } from './bracelet';
import { makeFieldKit } from './field-kit';
import { FirstPersonKit, type HandWork } from './first-person-kit';
import { habits } from './habits';
import { blank, gripped } from './pose';

const FRAME = 1 / 60;
/** Something for both hands. */
const boulder = { root: new Object3D(), half: 0.16, low: 0.03, ready: true };
boulder.root.name = 'boulder';

function mount(createKit?: typeof makeFieldKit, picture?: Picture) {
  const scene = new Scene(),
    foreground = new Scene(),
    camera = new PerspectiveCamera(75, 16 / 9);
  camera.rotation.order = 'YXZ';
  const held = new Set<InputAction>();
  const bus = new TypedEventBus<GameEventMap>();
  let lit: LitScreen | null = null;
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
    slope: [0, 0, 1] as Vec3,
    handles: null as Handles | null,
    chair: null as Handles | null,
    door: null as number | null,
    /** Metres of water over their feet. */
    water: 0,
    suit: null as string | null,
    /** Where on an animal their hand is. */
    stroked: null as Vec3 | null,
    bare: false,
    /** They read something that hangs in front of them. */
    lowered: false,
    glare: 0,
    winces: 0,
    afloat: 0,
    fear: 0,
    heard: [] as string[],
  };
  const kit = new FirstPersonKit({
    movement: () => state.mode,
    reducedMotion: () => state.reduced,
    own: () => ({ motion: state.own, feet: state.feet }),
    scanInFocus: () => state.focused,
    work: () => state.work,
    handles: () => state.handles,
    chair: () => state.chair,
    door: () => state.door,
    find: () => ({ shape: 'stone', tint: '#ff0000' }),
    heavy: {
      sample: new Object3D(),
      get: (item) => (item === 'itm_boulder' ? boulder : null),
    },
    suit: () => state.suit,
    stroked: () => state.stroked,
    bare: () => state.bare,
    lowered: () => state.lowered,
    sun: () => ({ way: [0, 0.1, -1], glare: state.glare }),
    winces: () => state.winces++,
    sound: (cue) => state.heard.push(cue),
    around: () => ({
      ...{ afloat: state.afloat, wave: null, walled: false, rain: 0, dusk: null },
      fear: state.fear,
      carries: () => true,
    }),
    ...(createKit && { createKit }),
    ...(picture && {
      senses: {
        scan: () => 0,
        hour: () => null,
        lungs: () => null,
        handling: () => null,
        picture: () => picture,
      },
    }),
  });
  camera.position.y = 1.62;
  const services = {
    bus,
    clock: state,
    world: { sampleWater: () => ({ depth: state.water }) },
    input: { isDown: (key: InputAction) => held.has(key), wasPressed: () => false },
    physics: {
      raycast: () =>
        state.solid && {
          point: state.solid,
          normal: state.slope,
          distance: 1,
          group: 'static',
          entity: null,
        },
    },
    render: {
      camera,
      scene,
      setScreen: (next: LitScreen | null) => void (lit = next),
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
  return {
    kit,
    bus,
    held,
    state,
    camera,
    scene,
    foreground,
    part,
    at,
    run,
    shown,
    screen: () => lit,
  };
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

it('has the picture fixed to the bracelet, on an arm that sways a little with the steps', () => {
  // Nothing is drawn on any screen of theirs.
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
  onTestFinished(() => void vi.unstubAllGlobals());
  let sheet: Sheet | null = null;
  const picture: Picture = { across: () => null, place: (now) => void (sheet = now) };
  const { state, camera, foreground, part, at, run, screen } = mount(undefined, picture);
  const eye = new PerspectiveCamera(58, 16 / 9);
  /** Where the picture is, going by the bracelet. */
  const place = () => {
    foreground.updateMatrixWorld(true);
    const rays = part('wrist-rays');
    if (!(rays instanceof Mesh)) throw new Error('No light');
    // As the renderer does it, right before it draws the light.
    const none = null as unknown as WebGLRenderer;
    rays.onBeforeRender(none, foreground, eye, new BufferGeometry(), new Material(), null as never);
    if (!sheet) throw new Error('No picture');
    const own = part('wrist-unit').matrixWorld.clone().invert();
    return own
      .multiply(eye.matrixWorldInverse.clone().invert())
      .multiply(eye.projectionMatrixInverse)
      .multiply(new Matrix4().fromArray(sheet.clip));
  };
  run(2);
  const fixed = place().elements;
  // The eye is told of the same place, for the mark that it leaves there.
  const { width, height, clip } = sheet as unknown as Sheet;
  const lit = screen();
  expect(lit).toMatchObject({ up: 1, sheet: true });
  const corner = new Vector4(width, height, 0, 1).applyMatrix4(new Matrix4().fromArray(clip));
  const mark = new Vector3(1, 1, 1).applyMatrix3(lit?.plane ?? new Matrix3());
  expect(mark.x / mark.z).toBeCloseTo(corner.x / corner.w, 5);
  expect(mark.y / mark.z).toBeCloseTo(corner.y / corner.w, 5);
  for (const [mode, speed] of [
    ['walking', 3.4],
    ['running', 6],
  ] as const) {
    state.mode = mode;
    const went = [Infinity, -Infinity];
    run(3, (time) => {
      camera.position.z -= speed * FRAME;
      if (time < 1) return;
      for (const [i, v] of place().elements.entries()) expect(v).toBeCloseTo(fixed[i] ?? NaN, 5);
      const { x } = at('wrist-unit');
      went[0] = Math.min(went[0] ?? 0, x);
      went[1] = Math.max(went[1] ?? 0, x);
    });
    const far = (went[1] ?? 0) - (went[0] ?? 0);
    expect(far).toBeGreaterThan(0.003);
    expect(far).toBeLessThan(0.012);
  }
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

/** Where the hands see that, which are drawn with a longer lens than the world. */
const seen = ({ x, y, z }: Vector3) => {
  const lens = Math.tan((58 * Math.PI) / 360) / Math.tan((75 * Math.PI) / 360);
  return new Vector3(x * lens, (y - 1.62) * lens, z);
};

it('puts a hand on the very part that they use, and stays with that while it moves', () => {
  for (const way of ['press', 'pinch', 'grip', 'lay'] as const)
    for (const x of [-0.2, 0.2]) {
      const { at, run, kit } = mount();
      run(0.5);
      const rest = at('left-hand');
      const part = new Vector3(x, 1.5, -0.6);
      const near = () => at('left-hand').distanceTo(seen(part));
      const waits = kit.use({
        ...{ way, holds: 0.6 },
        at: (out) => (out.makeTranslation(part.x, part.y, part.z), true),
      });
      expect(waits, way).toBeGreaterThan(0.1);
      expect(waits, way).toBeLessThan(0.4);
      run(waits + 0.1);
      // No further from it than a hand is long.
      const first = at('left-hand');
      expect(near(), way).toBeLessThan(0.24);
      run(0.3, () => (part.y += 0.12 * 2 * FRAME));
      expect(at('left-hand').y - first.y, way).toBeGreaterThan(0.045);
      expect(near(), way).toBeLessThan(0.24);
      run(1.2);
      expect(at('left-hand').distanceTo(rest), way).toBeLessThan(0.03);
      kit.dispose();
    }
});

it('lays a hand on what has no part to use, and leaves out what is nowhere', () => {
  const { state, bus, at, run, kit } = mount();
  run(0.5);
  const rest = at('left-hand');
  expect(kit.use()).toBe(0);
  state.solid = [0, 1.62, -0.7];
  bus.emit('interaction:performed', { target: entityId('a_thing'), verb: 'use' });
  run(0.4);
  expect(at('left-hand').distanceTo(seen(new Vector3(0, 1.62, -0.7)))).toBeLessThan(0.2);
  run(1);
  expect(at('left-hand').distanceTo(rest)).toBeLessThan(0.03);
  state.reduced = true;
  expect(kit.use()).toBe(0);
  kit.dispose();
});

it('stops stroking an animal that has gone, and sinks back without a jerk', () => {
  const { state, bus, at, run, kit } = mount();
  run(0.5);
  const rest = at('left-hand');
  state.stroked = [0, 1.55, -0.7];
  bus.emit('interaction:performed', { target: entityId('an_animal'), verb: 'pet' });
  run(1.3);
  const away = at('left-hand').distanceTo(rest);
  expect(away).toBeGreaterThan(0.15);
  state.stroked = null;
  let last = at('left-hand');
  let fastest = 0;
  const paths: number[] = [];
  run(1.4, () => {
    const hand = at('left-hand');
    fastest = Math.max(fastest, hand.distanceTo(last) / FRAME);
    last = hand;
    paths.push(hand.distanceTo(rest));
  });
  expect(fastest).toBeLessThan(1.6);
  // On its way at once, and never back to where the animal was.
  expect(paths[18]).toBeLessThan(away * 0.75);
  expect(paths[70]).toBeLessThan(0.03);
  kit.dispose();
});

it('pulls at what is held fast, instead of only touching it', () => {
  const pulls = (cue?: string) => {
    const { state, bus, at, run, kit } = mount();
    run(0.5);
    const rest = at('left-hand');
    state.solid = [0, 1.62, -1.2];
    bus.emit('interaction:performed', { target: entityId('a_thing'), verb: 'use' });
    if (cue) bus.emit('audio:cue', { cue: audioCueId(cue), position: null });
    // How often the hand draws back from what it reached for, by a centimetre or more.
    let turns = 0;
    let [far, back] = [at('left-hand').z, false];
    run(0.7, () => {
      const { z } = at('left-hand');
      if (back ? z > far : z < far) far = z;
      else if (Math.abs(z - far) > 0.01) {
        [far, back] = [z, !back];
        if (back) turns++;
      }
    });
    run(0.6);
    expect(at('left-hand').distanceTo(rest)).toBeLessThan(0.03);
    kit.dispose();
    return turns;
  };
  expect(pulls('held_metal')).toBe(pulls() + 1);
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
  expect(shown('held-scanner')).toBe(true);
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
  state.focused = false;
  run(1);
  expect(shown('held-scanner')).toBe(true);
  expect(at('right-hand').y).toBeCloseTo(low, 1);
});

it('has bare hands once the scanner is put away, and gets it out for as long as it is used', () => {
  const { state, held, run, shown } = mount();
  run(0.5);
  state.bare = true;
  run(1);
  expect(shown('held-scanner')).toBe(false);
  // Something to scan is not a reason to have it out.
  state.focused = true;
  run(1);
  expect(shown('held-scanner')).toBe(false);
  held.add('scan');
  run(0.8);
  expect(shown('held-scanner')).toBe(true);
  held.clear();
  run(1);
  expect(shown('held-scanner')).toBe(false);
  state.bare = false;
  run(1);
  expect(shown('held-scanner')).toBe(true);
  state.reduced = state.bare = true;
  run(0.1);
  expect(shown('held-scanner')).toBe(false);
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
  expect(at('left-hand').z).toBeLessThan(-0.45);
  expect(at('right-hand').x).toBeGreaterThan(0.25);
});

it('brings the other hand to the grip of a tool whose battery is changed', () => {
  const { state, at, run, shown } = mount();
  const tool = new Mesh();
  tool.name = 'arc-cutter';
  run(1);
  const apart = at('left-hand').distanceTo(at('right-hand'));
  state.work = { stroke: null, tool, style: 'steady', keep: 'used', reloading: true };
  run(0.52);
  expect(shown('arc-cutter')).toBe(true);
  expect(at('left-hand').distanceTo(at('right-hand'))).toBeLessThan(Math.min(0.25, apart / 2));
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

/** A seat with two grips and two pedals, that leans and stands anywhere. */
function cockpit(scene: Scene): Handles {
  const hull = new Object3D();
  hull.position.set(3, 5, -7);
  hull.rotation.set(0.1, 0.8, -0.05);
  scene.add(hull);
  const place = (x: number, y: number, z: number) => {
    const one = new Object3D();
    one.position.set(x, y, z);
    hull.add(one);
    return one;
  };
  return {
    seat: place(0, 0, 0),
    grips: [place(-0.2, -0.32, -0.5), place(0.2, -0.32, -0.5)],
    soles: [place(-0.14, -1.05, -0.75), place(0.14, -1.05, -0.75)],
  };
}

it('keeps both hands on the controls, wherever the eyes and the hull turn', () => {
  const { scene, camera, state, at, run, part } = mount();
  // As wide as the hands are drawn, so that both layers show the same place.
  camera.fov = 58;
  const handles = (state.handles = cockpit(scene));
  const hull = handles.seat.parent as Object3D;
  state.mode = 'piloting';
  const eyes = (yaw: number, pitch: number) => {
    scene.updateMatrixWorld(true);
    handles.seat.getWorldPosition(camera.position);
    camera.rotation.set(hull.rotation.x + pitch, hull.rotation.y + yaw, hull.rotation.z);
    camera.updateMatrixWorld(true);
  };
  const off = (i: 0 | 1) => {
    // What is on the bench is drawn with the world. It is where the grip is.
    scene.updateMatrixWorld(true);
    return at(i ? 'right-hand' : 'left-hand').distanceTo(
      handles.grips[i].getWorldPosition(new Vector3()),
    );
  };
  eyes(0, 0);
  run(1.5);
  const [left, right] = [off(0), off(1)];
  expect(left).toBeLessThan(0.09);
  expect(right).toBeLessThan(0.09);
  let most = 0;
  run(1, (time) => {
    eyes(0.7 * Math.sin(time * 5), -0.3 * time);
    most = Math.max(most, Math.abs(off(0) - left), Math.abs(off(1) - right));
  });
  expect(most).toBeLessThan(0.02);
  // Their own legs are under them when they look down.
  eyes(0, -1);
  run(0.1);
  expect(part('suit').parent?.visible).toBe(true);
  state.handles = null;
  state.mode = 'walking';
  camera.rotation.set(0, 0, 0);
  run(1.5);
  expect(handles.seat.children).toHaveLength(0);
});

it('shows somebody who sits in a chair their own body in it, while their feet are elsewhere', () => {
  for (const rests of ['chair', 'folded'] as const) {
    const { scene, camera, state, at, run, part } = mount();
    camera.fov = 58;
    const chair = (state.chair = { ...cockpit(scene), rests });
    (chair.seat.parent as Object3D).rotation.set(0, 0.8, 0);
    camera.rotation.set(-1, 0.8, 0);
    run(1.5);
    scene.updateMatrixWorld(true);
    const body = part('suit').parent as Object3D;
    expect(body.visible).toBe(true);
    // Under the eyes that the picture is drawn from, and not under those where they stood.
    const from = (one: Object3D) => one.getWorldPosition(new Vector3());
    expect(from(body).distanceTo(from(chair.seat))).toBeLessThan(1e-6);
    for (const i of [0, 1] as const)
      expect(at(i ? 'right-hand' : 'left-hand').distanceTo(from(chair.grips[i]))).toBeLessThan(
        0.02,
      );
    camera.rotation.x = 0;
    run(0.1);
    expect(body.visible).toBe(false);
    state.chair = null;
    run(1.5);
    expect(chair.seat.children).toHaveLength(0);
  }
});

it('moves each hand with its handle as one thing, however that turns', () => {
  const { scene, camera, state, part, run } = mount();
  camera.fov = 58;
  const handles = (state.handles = cockpit(scene));
  const hull = handles.seat.parent as Object3D;
  state.mode = 'piloting';
  // Each grip stands on a stick that tips in every direction, as far as any does.
  const sticks = handles.grips.map((grip) => {
    const stick = new Object3D();
    stick.position.copy(grip.position).y -= 0.16;
    hull.add(stick);
    stick.add(grip);
    grip.position.set(0, 0.16, 0);
    return stick;
  });
  scene.updateMatrixWorld(true);
  handles.seat.getWorldPosition(camera.position);
  camera.rotation.copy(hull.rotation);
  camera.updateMatrixWorld(true);
  run(1.5);
  /** Where the palm is, seen from its handle. */
  const held = (i: 0 | 1) => {
    scene.updateMatrixWorld(true);
    const palm = part(i ? 'right-hand' : 'left-hand').getWorldPosition(new Vector3());
    return handles.grips[i].worldToLocal(palm);
  };
  const [left, right] = [held(0), held(1)];
  let most = 0;
  run(2, (time) => {
    most = Math.max(most, held(0).distanceTo(left), held(1).distanceTo(right));
    for (const [i, stick] of sticks.entries())
      stick.rotation.set(0.4 * Math.sin(time * 9), 0.3 * i, 0.35 * Math.sin(time * 7 + i));
  });
  expect(most).toBeLessThan(0.003);
});

it('reaches for the frame of a door just before they are through it', () => {
  const { state, at, run } = mount();
  state.mode = 'piloting';
  state.door = 1.2;
  const near = () => {
    state.door = Math.max(0, (state.door ?? 0) - FRAME);
  };
  run(0.5, near);
  expect(at('left-hand').y).toBeLessThan(-0.45);
  let high = -1;
  run(0.6, () => {
    near();
    high = Math.max(high, at('left-hand').y);
  });
  expect(high).toBeGreaterThan(-0.15);
});

it('carries what they gathered to the pack, and nothing that went into a hold', () => {
  const { bus, run, shown } = mount();
  const gain = (hold: boolean) => {
    bus.emit('inventory:changed', {
      ...{ item: itemId('itm_test'), delta: 1, total: 1, reason: 'gathered' },
      ...(hold && { hold }),
    });
    let seen = 0;
    run(1.6, () => {
      if (shown('held-find')) seen++;
    });
    return seen * FRAME;
  };
  run(0.2);
  expect(gain(true)).toBe(0);
  expect(gain(false)).toBeCloseTo(0.6, 1);
  expect(shown('held-find')).toBe(false);
});

it('takes the mask off after a swim, with both hands on it, and shows none ashore', () => {
  const { state, bus, at, run, shown } = mount();
  run(0.5);
  expect(shown('mask-shell')).toBe(false);
  const cues: string[] = [];
  bus.on('audio:cue', ({ cue }) => cues.push(cue));
  const go = (mode: MovementMode, medium: 'air' | 'water', depth: number) => {
    state.mode = mode;
    state.water = depth;
    bus.emit('player:medium-changed', { medium, depth });
  };
  go('diving', 'water', 3);
  run(3);
  expect(shown('mask-shell')).toBe(true);
  go('walking', 'air', 0);
  run(1);
  expect(shown('mask-shell')).toBe(true);
  let loose = 0;
  run(9, () => {
    if (cues.at(-1) !== 'mask_off' || loose) return;
    loose = state.elapsed;
    // One hand on each side of the frame, a hand's breadth from its middle.
    const [left, right] = [at('left-hand'), at('right-hand')];
    expect(left.x).toBeLessThan(-0.08);
    expect(right.x).toBeGreaterThan(0.08);
    expect(Math.abs(left.y - right.y)).toBeLessThan(0.03);
  });
  expect(loose).toBeGreaterThan(0);
  expect(cues).toEqual(['mask_on', 'mask_wipe', 'mask_unlock', 'mask_clips', 'mask_off']);
  expect(shown('mask-shell')).toBe(false);
});

it('shows another suit on all of them at once, and lets go of the old one', () => {
  const { state, run, part, at } = mount();
  // With reduced motion nobody pulls it on.
  state.reduced = true;
  run(0.5);
  const worn = ['left-arm', 'right-arm', 'suit', 'leg'].map((name) => {
    const mesh: unknown = part(name);
    if (!(mesh instanceof Mesh)) throw new Error('Not a mesh');
    return mesh as Mesh;
  });
  const before = worn.map(({ geometry }) => geometry);
  const released = vi.fn();
  for (const one of before) one.addEventListener('dispose', released);
  const hand = at('left-hand');

  state.suit = 'itm_pressure_suit';
  run(FRAME);
  const after = worn.map(({ geometry }) => geometry);
  for (const [i, one] of after.entries()) expect(one).not.toBe(before[i]);
  expect(released).toHaveBeenCalledTimes(before.length);
  expect(at('left-hand').distanceTo(hand)).toBeLessThan(0.002);

  // It is made once, and not again for every picture.
  run(0.2);
  for (const [i, { geometry }] of worn.entries()) expect(geometry).toBe(after[i]);
  state.suit = null;
  run(FRAME);
  for (const [i, { geometry }] of worn.entries())
    expect(geometry.getAttribute('position').count).toBe(before[i]?.getAttribute('position').count);
});

it('pulls another suit on, one arm after the other', () => {
  const { state, run, part, bus } = mount();
  const cues: string[] = [];
  bus.on('audio:cue', ({ cue }) => cues.push(cue));
  run(0.5);
  const worn = ['left-arm', 'right-arm', 'suit'].map((name) => {
    const mesh: unknown = part(name);
    if (!(mesh instanceof Mesh)) throw new Error('Not a mesh');
    return mesh as Mesh;
  });
  const before = worn.map(({ geometry }) => geometry);
  const released = vi.fn();
  for (const one of before) one.addEventListener('dispose', released);
  state.suit = 'itm_pressure_suit';
  run(1);
  expect(part('suit')).toHaveProperty('geometry', before[2]);
  expect(released).not.toHaveBeenCalled();
  run(2.4);
  for (const [i, { geometry }] of worn.entries()) expect(geometry).not.toBe(before[i]);
  expect(released).toHaveBeenCalledTimes(before.length);
  expect(cues).toEqual(['suit_pull', 'suit_pull', 'suit_zip', 'suit_settle']);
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

it('holds the left hand before the sun, scanner in the other, and gives it up for a job', () => {
  const { kit, held, state, at, run } = mount();
  run(1);
  const low = at('left-hand').y;
  state.glare = 1;
  held.add('scan');
  run(8);
  expect(state.winces).toBe(1);
  expect(kit.shaded).toBeGreaterThan(0.95);
  expect(at('left-hand').y).toBeGreaterThan(low + 0.15);
  expect(at('left-hand').x).toBeLessThan(at('right-hand').x);
  state.work = { stroke: 0.3, tool: null };
  run(2);
  expect(kit.shaded).toBe(0);
  state.work = { stroke: null, tool: null };
  state.reduced = true;
  run(60);
  expect(state.winces).toBe(1);
  expect(at('left-hand').y).toBeLessThan(low + 0.05);
});

it('delegates cleanup to the injected kit after detaching it', () => {
  const model = makeFieldKit();
  const dispose = vi.fn(() => {
    expect(model.root.parent).toBeNull();
    model.dispose();
  });
  const { kit, scene } = mount(() => ({ ...model, dispose }));
  expect(scene.children).toContain(model.root);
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

it('has both hands on the mask beside a machine that they read, and lowers them again', () => {
  const { state, bus, at, run, shown, foreground } = mount();
  const cues: string[] = [];
  bus.on('audio:cue', ({ cue }) => cues.push(cue));
  Object.assign(state, { mode: 'diving', water: 3 });
  bus.emit('player:medium-changed', { medium: 'water', depth: 3 });
  run(3);
  Object.assign(state, { mode: 'walking', water: 0, lowered: true });
  bus.emit('player:medium-changed', { medium: 'air', depth: 0 });
  run(1);
  expect(at('left-hand').y).toBeLessThan(-0.5);
  let [wiped, off] = [0, 0];
  run(9, () => {
    foreground.updateMatrixWorld(true);
    if (cues.at(-1) === 'mask_wipe') wiped = Math.max(wiped, at('left-hand').y + 1);
    if (cues.at(-1) !== 'mask_off' || off) return;
    off = 1;
    for (const hand of ['left-hand', 'right-hand'] as const) {
      expect(shown(hand)).toBe(true);
      expect(Math.abs(at(hand).y)).toBeLessThan(0.12);
    }
  });
  expect(wiped).toBeGreaterThan(0.95);
  expect(off).toBe(1);
  expect(at('left-hand').y).toBeLessThan(-0.5);
});

it('has no mask on any more once they were carried from the water to somewhere dry', () => {
  const { state, bus, camera, run, shown } = mount();
  const cues: string[] = [];
  bus.on('audio:cue', ({ cue }) => cues.push(cue));
  Object.assign(state, { mode: 'diving', water: 3 });
  bus.emit('player:medium-changed', { medium: 'water', depth: 3 });
  run(3);
  expect(shown('mask-shell')).toBe(true);
  cues.length = 0;
  Object.assign(state, { mode: 'walking', water: 0 });
  camera.position.x += 80;
  bus.emit('player:medium-changed', { medium: 'air', depth: 0 });
  run(FRAME);
  run(8, () => {
    expect(shown('mask-shell')).toBe(false);
  });
  expect(cues.filter((cue) => cue.startsWith('mask_'))).toEqual([]);
});

it('puts away what they carry before that hand comes to the mask', () => {
  const { state, bus, at, run, shown } = mount();
  const cues: string[] = [];
  bus.on('audio:cue', ({ cue }) => cues.push(cue));
  const tool = new Mesh();
  tool.name = 'habitat-builder';
  state.work = { stroke: null, tool, keep: 'carried' };
  run(1);
  expect(shown('habitat-builder')).toBe(true);
  let near = 0;
  const watch = () => {
    if (at('right-hand').length() > 0.33) return;
    near++;
    expect(shown('habitat-builder')).toBe(false);
  };
  // Head first into the water, where there is no time to lose.
  Object.assign(state, { mode: 'diving', water: 3 });
  bus.emit('player:medium-changed', { medium: 'water', depth: 1 });
  run(2, watch);
  expect(near).toBeGreaterThan(5);
  near = 0;
  Object.assign(state, { mode: 'walking', water: 0 });
  bus.emit('player:medium-changed', { medium: 'air', depth: 0 });
  run(9, watch);
  expect(cues.at(-1)).toBe('mask_off');
  expect(near).toBeGreaterThan(30);
  // And there it is again.
  expect(shown('habitat-builder')).toBe(true);
});

it('keeps the drive until the mask is on, and never shows it without hands on it', () => {
  const { kit, state, bus, foreground, at, run, shown, part } = mount();
  const drive = new Object3D();
  drive.name = 'drive';
  run(0.5);
  state.mode = 'swimming';
  state.water = 3;
  state.work = { stroke: null, tool: null, drive: { model: drive, load: 0, charge: 1 } };
  bus.emit('player:medium-changed', { medium: 'water', depth: 3 });
  /** Metres from the drive to the hand that is further from it, while it can be seen. */
  let apart = 0;
  const watch = () => {
    if (!foreground.getObjectByName('drive') || !shown('drive')) return;
    const grip = at('drive');
    apart = Math.max(apart, at('left-hand').distanceTo(grip), at('right-hand').distanceTo(grip));
  };
  run(0.3, watch);
  expect(shown('mask-shell')).toBe(true);
  expect(shown('drive')).toBe(false);
  expect(kit.masking).toBe(true);
  run(3, watch);
  expect(shown('drive')).toBe(true);
  expect(kit.masking).toBe(false);
  // Both fists are round its grips and stay there, whether it rests or pulls.
  const palm = blank();
  gripped(new Matrix4(), -1, palm, 0.017);
  const away = Math.hypot(...palm.subarray(0, 3));
  const fist = (side: -1 | 1) =>
    part('drive')
      .worldToLocal(at(side > 0 ? 'right-hand' : 'left-hand'))
      .distanceTo(new Vector3(0.15 * side, -0.017, 0.1));
  for (const load of [0, 1, 0.4]) {
    state.work = { stroke: null, tool: null, drive: { model: drive, load, charge: 1 } };
    run(0.8, () => {
      foreground.updateMatrixWorld(true);
      expect(Math.abs(fist(-1) - away)).toBeLessThan(0.004);
      expect(Math.abs(fist(1) - away)).toBeLessThan(0.004);
    });
  }
  // Standing up out of the water, where there is no drive to be had any more.
  state.mode = 'walking';
  state.water = 0;
  state.work = { stroke: null, tool: null };
  bus.emit('player:medium-changed', { medium: 'air', depth: 0 });
  run(1, watch);
  expect(foreground.getObjectByName('drive')).toBeUndefined();
  expect(apart).toBeLessThan(0.45);
});

it('leaves what it does for no reason as soon as somebody looks round or presses anything', () => {
  const { kit, held, state, camera, at, run } = mount();
  run(1);
  const rest = at('left-hand');
  const ends = [
    () => held.add('move_forward'),
    () => (camera.rotation.y += 0.01),
    () => (state.mode = 'crouching'),
  ];
  for (const end of ends) {
    expect(kit.fidget(habits.rain)).toBe(true);
    run(1.4);
    expect(at('left-hand').distanceTo(rest)).toBeGreaterThan(0.12);
    const heard = state.heard.length;
    expect(heard).toBeGreaterThan(0);
    run(0.7, end);
    held.clear();
    state.mode = 'walking';
    run(0.6);
    expect(at('left-hand').distanceTo(rest)).toBeLessThan(0.06);
    // What it would have been heard doing later is not heard either.
    run(3);
    expect(state.heard).toHaveLength(heard);
  }
  // And it never keeps a hand from what somebody wants it for.
  expect(kit.fidget(habits.rain)).toBe(true);
  run(0.5);
  expect(kit.flinch()).toBe(true);
  state.reduced = true;
  run(0.1);
  expect(kit.fidget(habits.rain)).toBe(false);
});

it('throws what they found straight up, whichever way they look', () => {
  const { kit, bus, camera, held, at, run, shown } = mount();
  camera.rotation.x = -0.6;
  run(0.5);
  bus.emit('inventory:changed', {
    ...{ item: itemId('itm_pebble'), delta: 1, total: 1, reason: 'gathered' },
  });
  // Not that they do something else first.
  held.add('crouch');
  run(3);
  held.clear();
  expect(kit.fidget(habits.toss)).toBe(true);
  let high = 0;
  const up = new Vector3(0, 1, 0).applyQuaternion(camera.quaternion.clone().invert());
  run(1.3, () => {
    if (!shown('held-find')) return;
    const off = at('held-find').sub(at('left-hand'));
    const along = off.dot(up);
    if (along < 0.1) return;
    high = Math.max(high, along);
    expect(off.addScaledVector(up, -along).length()).toBeLessThan(0.06);
  });
  expect(high).toBeGreaterThan(0.15);
});

it('sways land for somebody who comes out of the sea, and not with reduced motion', () => {
  const { kit, state, run } = mount();
  let most = 0;
  const watch = () => (most = Math.max(most, Math.abs(kit.motion.sea.aside)));
  Object.assign(state, { mode: 'swimming', afloat: 1 });
  // Nobody has the time to swim for that long here.
  for (let i = 0; i < 500; i++) kit.update(1);
  run(0.1, watch);
  expect(most).toBe(0);
  Object.assign(state, { mode: 'walking', afloat: 0 });
  run(12, watch);
  expect(most).toBeGreaterThan(0.2);
  state.reduced = true;
  run(0.1);
  expect(Math.abs(kit.motion.sea.aside)).toBe(0);
});

const gathers = (bus: TypedEventBus, ...items: string[]) => {
  for (const item of items)
    bus.emit('inventory:changed', {
      ...{ item: itemId(item), delta: 1, total: 1, reason: 'gathered' },
    });
};

it('takes something heavy with both hands, and is slower for as long as that lasts', () => {
  const { kit, bus, at, run, shown } = mount();
  const cues: string[] = [];
  bus.on('audio:cue', ({ cue }) => cues.push(cue));
  run(0.5);
  // Of several things at once, the heavy one is what they notice.
  gathers(bus, 'itm_pebble', 'itm_boulder', 'itm_pebble');
  let [seen, least, dip] = [0, 1, 0];
  run(3.4, () => {
    least = Math.min(least, kit.burden);
    dip = Math.max(dip, kit.motion.dip);
    if (!shown('boulder')) return;
    seen++;
    const [left, right, thing] = [at('left-hand'), at('right-hand'), at('boulder')];
    expect(thing.distanceTo(left.add(right).multiplyScalar(0.5))).toBeLessThan(0.06);
    expect(shown('held-find')).toBe(false);
  });
  expect(seen * FRAME).toBeGreaterThan(1.8);
  expect(least).toBeLessThan(0.85);
  expect(least).toBeGreaterThanOrEqual(0.74);
  expect(dip).toBeGreaterThan(0.8);
  expect(cues.filter((cue) => cue.startsWith('heft'))).toEqual(['heft_lift', 'heft_set']);
  run(1.5);
  expect(shown('boulder')).toBe(false);
  expect(kit.burden).toBeGreaterThan(0.99);
});

it('lets the heavy thing go for whatever matters more', () => {
  const { kit, bus, state, run, shown } = mount();
  run(0.5);
  gathers(bus, 'itm_boulder');
  run(1.2);
  expect(shown('boulder')).toBe(true);
  expect(kit.flinch()).toBe(true);
  run(0.4);
  expect(shown('boulder')).toBe(false);
  run(3);
  // Nobody who is afraid for their life stops to lift anything.
  state.fear = 0.8;
  gathers(bus, 'itm_boulder');
  let [heavy, small] = [0, 0];
  run(1.6, () => {
    heavy += Number(shown('boulder'));
    small += Number(shown('held-find'));
  });
  expect(heavy).toBe(0);
  expect(small).toBeGreaterThan(20);
  expect(kit.burden).toBeGreaterThan(0.99);
});

it('only lets something heavy be heard with reduced motion', () => {
  const { kit, bus, state, at, run, shown } = mount();
  const cues: string[] = [];
  bus.on('audio:cue', ({ cue }) => cues.push(cue));
  state.reduced = true;
  run(0.2);
  const hand = at('left-hand');
  gathers(bus, 'itm_boulder');
  run(1.5, () => {
    expect(shown('boulder')).toBe(false);
    expect(kit.burden).toBe(1);
  });
  expect(at('left-hand').distanceTo(hand)).toBeLessThan(1e-6);
  expect(cues).toEqual(['heft_set']);
});

it('is heavy out of the sea, drips, and leaves wet boots behind that dry', () => {
  const { kit, state, camera, scene, run, shown } = mount();
  const prints = scene.getObjectByName('wet-prints');
  state.mode = 'swimming';
  state.water = 1.5;
  run(7);
  expect(kit.motion.sodden).toBeLessThan(0.02);
  expect(kit.burden).toBe(1);
  expect(shown('drips')).toBe(false);
  state.mode = 'walking';
  state.water = 0;
  state.solid = [0, 1, 0];
  state.slope = [0, 1, 0];
  let [heavy, drips] = [0, 0];
  const walk = () => {
    camera.position.z -= 2.8 * FRAME;
    heavy = Math.max(heavy, kit.motion.sodden);
    drips += Number(shown('drips'));
  };
  run(2.5, walk);
  expect(heavy).toBeGreaterThan(0.5);
  expect(kit.burden).toBeLessThan(0.95);
  expect(kit.burden).toBeGreaterThan(0.8);
  expect(drips).toBeGreaterThan(60);
  expect(prints?.visible).toBe(true);
  run(12, walk);
  expect(kit.burden).toBeGreaterThan(0.98);
  run(60);
  expect(shown('drips')).toBe(false);
  run(60);
  expect(prints?.visible).toBe(false);
});
