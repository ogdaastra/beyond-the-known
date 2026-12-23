import {
  PerspectiveCamera,
  Scene,
  Mesh,
  type BufferGeometry,
  type MeshLambertMaterial,
} from 'three';
import { expect, it, vi } from 'vitest';
import type { InputAction, MovementMode } from '../contracts';
import { FirstPersonKit } from './first-person-kit';

import { makeFieldKit } from './field-kit';

function mount(factory?: typeof makeFieldKit) {
  const scene = new Scene(),
    foreground = new Scene(),
    camera = new PerspectiveCamera();
  const held = new Set<InputAction>();
  const state = {
    mode: 'walking' as MovementMode,
    reduced: false,
    paused: false,
    elapsed: 0,
    focused: false,
  };
  const kit = new FirstPersonKit(
    () => state.mode,
    () => state.reduced,
    factory,
    undefined,
    undefined,
    () => state.focused,
  );
  kit.init({
    clock: state,
    input: { isDown: (key) => held.has(key), wasPressed: (key) => held.has(key) },
    render: {
      camera,
      add: (object, layer) => (layer === 'viewmodel' ? foreground : scene).add(object),
      remove: (object) => object.removeFromParent(),
    },
  });
  const part = (name: string) => {
    const object = scene.getObjectByName(name) ?? foreground.getObjectByName(name);
    if (!(object instanceof Mesh)) throw new Error('Missing ' + name);
    return object as Mesh<BufferGeometry, MeshLambertMaterial>;
  };
  return { kit, held, state, camera, scene, foreground, part };
}
it('poses from actual travel, freezes for pause and respects reduced motion', () => {
  const { kit, held, state, camera, part } = mount();
  const hand = part('open-glove');
  const rest = hand.position.clone();
  camera.position.z -= 0.1;
  kit.update(1 / 30);
  expect(hand.position.equals(rest)).toBe(false);
  const walking = hand.position.clone();
  state.paused = true;
  held.add('use_equipment');
  kit.update(1);
  expect(hand.position.equals(walking)).toBe(true);
  expect(part('held-receiver').visible).toBe(false);
  state.paused = false;
  state.reduced = true;
  kit.update(1 / 30);
  expect(hand.position.equals(rest)).toBe(true);
  expect(part('held-receiver').visible).toBe(true);
  expect(part('held-scanner').visible).toBe(false);
  state.mode = 'diving';
  kit.update(1 / 30);
  expect(hand.position.y).toBeGreaterThan(rest.y);
  kit.dispose();
});
it('keeps the body upright while looking down and releases shared resources once', () => {
  const { kit, scene, part, camera } = mount();
  const body = part('suit').parent;
  expect(body?.visible).toBe(false);
  camera.rotation.set(-1.5, 0.7, 0, 'YXZ');
  kit.update(1 / 60);
  expect(body?.visible).toBe(true);
  expect(body?.rotation.x).toBeCloseTo(0);
  expect(body?.rotation.y).toBe(0.7);
  const released = vi.fn();
  const mesh = part('suit');
  mesh.material.addEventListener('dispose', released);
  mesh.geometry.addEventListener('dispose', released);
  kit.dispose();
  kit.dispose();
  expect(scene.children).toHaveLength(0);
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
  const { kit, state, scene, foreground, camera, part } = mount();
  state.reduced = true;
  kit.update(0);
  const scanner = part('held-scanner');
  const release = vi.fn();
  scanner.geometry.addEventListener('dispose', release);
  const initial = scanner.getWorldPosition(camera.position.clone());
  camera.position.set(4, 2, -9);
  camera.rotation.x = -1.4;
  camera.fov = 95;
  kit.update(1 / 60);
  expect(scene.getObjectByName('suit')).toBeDefined();
  expect(scene.getObjectByName('held-scanner')).toBeUndefined();
  expect(foreground.getObjectByName('suit')).toBeUndefined();
  expect(foreground.getObjectByName('held-scanner')).toBe(scanner);
  expect(scanner.getWorldPosition(camera.position.clone())).toEqual(initial);
  expect(initial.z).toBeLessThan(-0.55);
  kit.dispose();
  expect(foreground.children).toHaveLength(0);
  expect(release).toHaveBeenCalledOnce();
});

it.each(['swimming', 'diving', 'climbing'] as const)(
  'uses travel to alternate hands while %s',
  (mode) => {
    const { kit, held, state, camera, part } = mount();
    state.mode = mode;
    state.reduced = true; // Capture the exact stationary pose for this stance.
    kit.update(0);
    state.reduced = false;
    const glove = part('open-glove');
    const wrist = part('held-scanner').parent;
    if (!wrist) throw new Error('Missing wrist');
    const left = glove.position.clone(),
      right = wrist.position.clone();
    for (let i = 0; i < 8; i++) {
      camera.position.y += 0.05;
      kit.update(1 / 30);
    }
    expect(glove.position.y).toBeGreaterThan(left.y);
    expect(wrist.position.y).toBeLessThan(right.y);
    kit.update(1);
    expect(glove.position.distanceTo(left)).toBeLessThan(0.001);
    held.add('scan');
    kit.update(1);
    const raised = wrist.position.clone();
    camera.position.z -= 0.2;
    kit.update(1 / 30);
    expect(wrist.position.distanceTo(raised)).toBeLessThan(0.001);
    state.reduced = true;
    kit.update(1 / 60);
    expect(glove.position).toEqual(left);
    kit.dispose();
  },
);

it('tucks both wrists in tight stances without displacing a raised instrument', () => {
  const { part, kit, state, held } = mount();
  const hand = part('open-glove'),
    grip = part('held-scanner').parent;
  if (!grip) throw new Error('Missing wrist');
  state.reduced = true;
  kit.update(0);
  const left = hand.position.clone(),
    rest = grip.position.clone();
  held.add('scan');
  kit.update(0);
  const raised = grip.position.clone();
  for (const mode of ['crouching', 'climbing'] as const) {
    state.mode = mode;
    held.clear();
    kit.update(0);
    expect(hand.position.z).toBeGreaterThan(left.z);
    expect(grip.position.z).toBeGreaterThan(rest.z);
    expect(grip.position.y).toBeLessThan(rest.y);
    held.add('scan');
    kit.update(0);
    expect(grip.position).toEqual(raised);
  }
  held.clear();
  state.mode = 'walking';
  kit.update(0);
  expect(grip.position).toEqual(rest);
  kit.dispose();
});

it('lowers the resting grip while retaining the raised working position', () => {
  const { part, camera, state, kit, held } = mount();
  camera.aspect = 16 / 9;
  state.reduced = true;
  kit.update(0);
  const wrist = part('held-scanner').parent;
  if (!wrist) throw new Error('Missing grip');
  const rest = wrist.position.clone();
  expect(rest.y).toBeLessThan(-0.46);
  expect(rest.z).toBeLessThan(-0.8);
  for (const action of ['scan', 'use_equipment'] as const) {
    held.add(action);
    kit.update(0);
    expect(wrist.position.x).toBeCloseTo(0.214);
    expect(wrist.position.y).toBeCloseTo(-0.203);
    expect(wrist.position.z).toBeCloseTo(-0.54);
    held.clear();
    kit.update(0);
    expect(wrist.position).toEqual(rest);
  }
  kit.dispose();
});

it('readies the scanner on focus and settles a held scan through footsteps', () => {
  const { part, state, held, kit, camera } = mount();
  const hand = part('held-scanner').parent;
  if (!hand) throw new Error('Missing grip');
  const idle = hand.position.y;
  state.focused = true;
  kit.update(0.2);
  const ready = hand.position.y;
  expect(ready).toBeGreaterThan(idle + 0.08);
  state.mode = 'climbing';
  kit.update(0.5);
  expect(hand.position.y).toBeLessThan(idle);
  state.mode = 'walking';
  kit.update(0.5);
  held.add('scan');
  kit.update(0.1);
  expect(hand.position.y).toBeGreaterThan(ready + 0.14);
  kit.update(0.4);
  const raised = hand.position.clone();
  const angle = hand.rotation.z;
  for (let i = 0; i < 15; i++) {
    camera.position.z -= 0.1;
    state.elapsed += 1 / 30;
    kit.update(1 / 30);
    expect(hand.position.distanceTo(raised)).toBeLessThan(0.0001);
    expect(hand.rotation.z).toBeCloseTo(angle, 4);
  }
  held.clear();
  state.focused = false;
  state.reduced = true;
  kit.update(0);
  expect(hand.position.y).toBe(idle);
  kit.dispose();
});
