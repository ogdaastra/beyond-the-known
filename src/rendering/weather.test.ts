import { FogExp2, Points, Scene, type BufferGeometry, type ShaderMaterial } from 'three';
import { expect, it, vi } from 'vitest';
import { createAtmosphere } from './atmosphere';

it('keeps the underwater palette independent of the latest air study', () => {
  const scene = new Scene();
  const sky = createAtmosphere(scene);
  if (!(scene.fog instanceof FogExp2)) throw new Error('Missing fog');
  const fog = scene.fog,
    day = fog.clone();
  sky.setMedium('water');
  const wet = fog.clone();
  sky.setWeather({ dusk: 1, fogScale: 2, particles: 1 });
  expect(fog.density).toBe(wet.density);
  expect(fog.color.equals(wet.color)).toBe(true);
  expect(scene.getObjectByName('air-motes')).toBeUndefined();
  sky.setMedium('air');
  expect(fog.color.getHex()).toBe(0xdc8779);
  expect(fog.density).toBe(day.density * 2);
  expect(() => {
    sky.setWeather({ fogScale: NaN });
  }).toThrow(RangeError);
  expect(fog.density).toBe(day.density * 2);
  sky.setWeather({});
  expect(fog.color.equals(day.color)).toBe(true);
  expect(fog.density).toBe(day.density);
  sky.dispose();
});

it('drifts one shared buffer, suppresses motion when requested and frees both resources', () => {
  const scene = new Scene();
  const sky = createAtmosphere(scene);
  sky.setQuality('low');
  sky.setWeather({ wind: [2, -1], particles: 1 });
  expect(scene.getObjectByName('air-motes')).toBeUndefined();
  sky.setQuality('medium');
  const points = scene.getObjectByName('air-motes') as Points<BufferGeometry, ShaderMaterial>;
  expect(points).toBeInstanceOf(Points);
  expect(points.geometry.drawRange.count).toBe(96);
  sky.advance(0.5);
  const drift: unknown = points.material.uniforms['drift']?.value;
  expect(drift).toMatchObject({ x: 1, y: 0.03, z: -0.5 });
  sky.setQuality('high');
  expect(points.geometry.drawRange.count).toBe(192);
  sky.setMedium('water');
  expect(points.visible).toBe(false);
  sky.advance(1);
  expect(drift).toMatchObject({ x: 1 });
  sky.setMedium('air');
  expect(points.visible).toBe(true);
  sky.setWeather({ particles: 1, reducedMotion: true });
  expect(points.visible).toBe(false);
  const free = vi.fn();
  points.geometry.addEventListener('dispose', free);
  points.material.addEventListener('dispose', free);
  sky.dispose();
  expect(free).toHaveBeenCalledTimes(2);
  expect(scene.children).toHaveLength(0);
});
