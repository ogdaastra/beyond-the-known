import { PerspectiveCamera, Vector3 } from 'three';
import { expect, it } from 'vitest';
import type { GameServices } from '../contracts';
import { Body } from './body';
import { HeadMotion } from './head-motion';

const AIM = new Vector3(0, 0, -1).applyAxisAngle(new Vector3(0, 1, 0), 0.4);

function mount() {
  const camera = new PerspectiveCamera();
  camera.rotation.order = 'YXZ';
  const clock = { elapsed: 0, paused: false };
  const state = { still: false, share: 1 };
  const { motion } = new Body();
  const head = new HeadMotion(
    () => motion,
    () => state.still,
    () => state.share,
  );
  head.init({ render: { camera }, clock } as unknown as GameServices);
  const eye = new Vector3(3, 2, 1);
  /** The furthest that the eyes get from where they were put, and the furthest that they lean. */
  const run = (seconds: number, each?: (time: number) => void) => {
    const most = { far: 0, lean: 0, low: 0 };
    for (let i = 0; i < seconds * 60; i++) {
      clock.elapsed += 1 / 60;
      camera.position.copy(eye);
      camera.rotation.set(0, 0.4, 0);
      each?.(i / 60);
      head.update(1 / 60);
      most.far = Math.max(most.far, camera.position.distanceTo(eye));
      most.low = Math.min(most.low, camera.position.y - eye.y);
      most.lean = Math.max(most.lean, Math.abs(camera.rotation.z));
    }
    return most;
  };
  return { camera, clock, state, motion, head, run, eye };
}

it('moves the eyes with the steps, and by little', () => {
  const { motion, run } = mount();
  motion.pace = 1;
  const { far, lean } = run(3, () => {
    motion.gait += 1 / 60;
    if (motion.gait * 2 - Math.floor(motion.gait * 2) < 1 / 30) motion.steps++;
  });
  expect(far).toBeGreaterThan(0.01);
  expect(far).toBeLessThan(0.05);
  expect(lean).toBeLessThan(0.02);
});

it('gives at the knees on a landing, and stands up again', () => {
  const { motion, run } = mount();
  let first = true;
  const { low } = run(0.4, () => {
    motion.landed = first ? 7 : 0;
    first = false;
  });
  expect(low).toBeLessThan(-0.03);
  expect(low).toBeGreaterThan(-0.26);
  run(1);
  expect(run(0.1).low).toBeGreaterThan(-0.02);
});

it('leans into a turn in the water, and never far', () => {
  const { motion, run } = mount();
  motion.wet = 1;
  motion.spin = 2;
  expect(run(1.5).lean).toBeGreaterThan(0.01);
  motion.spin = 40;
  expect(run(1.5).lean).toBeLessThan(0.08);
});

it('leaves the eyes alone with reduced motion, and puts them back at the end', () => {
  const { motion, state, run, head, camera, eye } = mount();
  motion.pace = 1;
  run(1, () => (motion.gait += 1 / 60));
  head.dispose();
  expect(camera.position.distanceTo(eye)).toBeLessThan(1e-9);
  const calm = mount();
  calm.state.still = true;
  state.still = true;
  calm.motion.pace = calm.motion.wet = calm.motion.stroke = 1;
  expect(calm.run(1)).toEqual({ far: 0, lean: 0, low: 0 });
});

it('moves them by as much of it as somebody wants', () => {
  const far = (share: number) => {
    const { state, motion, run } = mount();
    state.share = share;
    motion.pace = 1;
    return run(2, () => {
      motion.gait += 1 / 60;
    }).far;
  };
  const whole = far(1);
  expect(far(0.5)).toBeCloseTo(whole / 2, 3);
  expect(far(0)).toBe(0);
});

it('sways land and shifts from leg to leg without moving what is in the middle of the view', () => {
  const { motion, camera, run } = mount();
  const ahead = new Vector3();
  let [off, far, lean] = [0, 0, 0];
  for (let time = 0; time < 12; time += 0.1) {
    motion.sea.aside = Math.sin(time);
    motion.sea.up = Math.cos(time);
    motion.weight = Math.sin(0.4 * time);
    const most = run(0.1);
    far = Math.max(far, most.far);
    lean = Math.max(lean, most.lean);
    off = Math.max(off, camera.getWorldDirection(ahead).angleTo(AIM));
  }
  expect(lean).toBeGreaterThan(0.005);
  expect(lean).toBeLessThan(0.018);
  expect(far).toBeLessThan(0.035);
  expect(off).toBeLessThan(0.001);
});
