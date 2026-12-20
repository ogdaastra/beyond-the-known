import { PerspectiveCamera, Scene } from 'three';
import { expect, it } from 'vitest';
import { TypedEventBus } from '../core';
import { FieldPod } from './field-pod';

it('follows loaded water, pauses on scan, and releases every moving focus point', () => {
  const bus = new TypedEventBus();
  const camera = new PerspectiveCamera();
  const scene = new Scene();
  const clock = { paused: false, elapsed: 0 };
  let ground: number | null = null;
  const pod = new FieldPod('test_pod', [0, -15, 0], 8, () => false);
  pod.init({
    bus,
    clock,
    world: { heightAt: () => ground },
    render: {
      camera,
      add: (group) => {
        scene.add(group);
      },
      remove: (group) => {
        scene.remove(group);
      },
    },
  });
  const first = pod.members[0];
  if (!first) throw new Error('No pod');
  expect(scene.children.length).toBe(3);
  pod.update(1 / 60);
  expect(first.view.visible).toBe(false);
  ground = -15;
  pod.update(1 / 60);
  const start = first.view.position.clone();
  for (let i = 0; i < 60; i++) pod.update(1 / 60);
  expect(first.view.position.distanceTo(start)).toBeCloseTo(0.5, 2);
  expect(first.position[1] + 0.9).toBeCloseTo(first.view.position.y);
  bus.emit('scanner:scan-completed', { target: first.target, discovery: null });
  for (let i = 0; i < 90; i++) pod.update(1 / 60);
  const resting = first.view.position.clone();
  for (let i = 0; i < 60; i++) pod.update(1 / 60);
  expect(first.view.position.distanceTo(resting)).toBeLessThan(0.01);
  for (let i = 0; i < 120; i++) pod.update(1 / 60);
  expect(first.view.position.distanceTo(resting)).toBeGreaterThan(0.45);
  camera.position.x = 99;
  pod.update(1 / 60);
  expect(first.view.visible).toBe(false);
  expect(Number.isFinite(first.position[0])).toBe(false);
  pod.dispose();
  pod.dispose();
  expect(scene.children).toHaveLength(0);
});
