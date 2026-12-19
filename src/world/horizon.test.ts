import { BoxGeometry, Mesh, Scene, type Material } from 'three';
import { expect, it, vi } from 'vitest';
import { placeHorizon } from './horizon';

it('keeps two low silhouettes and disposes their shared finish exactly once', () => {
  const scene = new Scene();
  const make = vi.fn(() => new BoxGeometry());
  const dispose = placeHorizon(scene, make);
  expect(make).toHaveBeenCalledWith('fins', 1);
  expect(make).toHaveBeenCalledWith('cleft', 1);
  const [a, b] = scene.children;
  if (!(a instanceof Mesh) || !(b instanceof Mesh)) throw new Error('Missing profiles');
  expect(a.material).toBe(b.material);
  const release = vi.spyOn(a.material as Material, 'dispose');
  const geometry = make.mock.results.map(({ value }) => vi.spyOn(value as BoxGeometry, 'dispose'));
  dispose();
  expect(scene.children).toHaveLength(0);
  expect(release).toHaveBeenCalledOnce();
  for (const spy of geometry) expect(spy).toHaveBeenCalledOnce();
});

it('cleans up the first profile if the second is unavailable', () => {
  const scene = new Scene();
  const first = new BoxGeometry();
  const release = vi.spyOn(first, 'dispose');
  expect(() =>
    placeHorizon(scene, (key) => {
      if (key === 'cleft') throw new Error('Missing profile');
      return first;
    }),
  ).toThrow('Missing profile');
  expect(release).toHaveBeenCalledOnce();
  expect(scene.children).toHaveLength(0);
});
