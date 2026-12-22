import { type Mesh, type BufferGeometry, type ShaderMaterial, Color, Scene, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { createSeaLight } from './sea-light';
import { createAtmosphere } from './atmosphere';
import { createWater } from './water';

function setup() {
  return createWater(new Scene(), {
    horizon: new Color(),
    zenith: new Color(),
    airFogScale: { value: 1 },
    disc: { value: 1 },
    sunlight: new Color(),
    sunDirection: new Vector3(),
  });
}

it('tracks negative and elevated water levels and disables stale bounds on replacement', () => {
  const water = setup();
  const { seaLevel, seaTop, seaCount, seaBounds } = water.light.uniforms;
  const lower = { min: [-10, -4], max: [0, 20], surfaceY: -4 } as const;
  water.replace([lower, { min: [0, -4], max: [10, 20], surfaceY: 3 }]);
  expect(seaTop.value).toBe(3);
  expect(seaLevel.value.slice(0, 2)).toEqual(new Float32Array([-4, 3]));
  expect(seaBounds.value[0]?.toArray()).toEqual([-10, -4, 0, 20]);
  water.replace([lower]);
  expect(seaCount.value).toBe(1);
  expect(seaTop.value).toBe(-4);
  water.replace([]);
  expect(seaCount.value).toBe(0);
  expect(seaTop.value).toBeLessThan(-512);
  water.dispose();
});

it('puts the shadow of a long body on the bed and takes it away', () => {
  const water = setup();
  const { seaShade, seaShadeSize } = water.light.uniforms;
  expect(seaShadeSize.value.y).toBe(0);
  water.light.shade(
    [
      [0, -4, 0],
      [2, -5, 6],
      [4, -6, 12],
    ],
    2.5,
    0.5,
  );
  expect(seaShade.value.map((point) => point.toArray())).toEqual([
    [0, -4, 0],
    [2, -5, 6],
    [4, -6, 12],
  ]);
  expect(seaShadeSize.value.toArray()).toEqual([2.5, 0.5]);
  water.light.shade(null, 2.5, 0.5);
  expect(seaShadeSize.value.y).toBe(0);
  water.dispose();
});

it('shares one phase for detail, holding it on low, reduced motion and dry worlds', () => {
  const water = setup();
  const { seaTime, seaDetail } = water.light.uniforms;
  water.advance(1);
  expect(seaTime.value).toBe(0);
  water.replace([{ min: [-10, -4], max: [10, 20], surfaceY: 0 }]);
  water.advance(0.5);
  water.setReducedMotion(true);
  water.advance(1);
  water.setQuality('low');
  water.setReducedMotion(false);
  water.advance(1);
  expect(seaTime.value).toBe(0.5);
  expect(seaDetail.value).toBe(false);
  water.setQuality('high');
  water.advance(0.25);
  expect(seaTime.value).toBe(0.75);
  water.dispose();
});

it('shares immersion and animation state between the sky and water surface', () => {
  const scene = new Scene();
  const light = createSeaLight();
  const air = createAtmosphere(scene, light);
  const water = createWater(scene, air, light);
  water.replace([{ min: [-20, -20], max: [20, 20], surfaceY: 0 }]);
  const sky = scene.getObjectByName('day-sky') as Mesh<BufferGeometry, ShaderMaterial>;
  const plane = scene.getObjectByName('water-surfaces')?.children[0] as Mesh<
    BufferGeometry,
    ShaderMaterial
  >;
  air.setImmersion(18);
  water.advance(1);
  expect(sky.material.uniforms['seaEyeDepth']?.value).toBe(18);
  expect(plane.material.uniforms['seaEyeDepth']).toBe(light.uniforms.seaEyeDepth);
  expect(plane.material.uniforms['time']).toBe(sky.material.uniforms['seaTime']);
  expect(sky.material.uniforms['seaTime']?.value).toBe(1);
  air.setImmersion(0);
  expect(plane.material.uniforms['seaEyeDepth']?.value).toBe(0);
  water.dispose();
  air.dispose();
});

it('measures the eye from the surface right above it, and trusts the report anywhere else', () => {
  const water = setup();
  const { seaEyeDepth } = water.light.uniforms;
  water.replace([
    { min: [-10, -10], max: [0, 10], surfaceY: 0 },
    { min: [0, -10], max: [10, 10], surfaceY: 4 },
  ]);
  water.light.settle(new Vector3(-5, -2.6, 0), 3);
  expect(seaEyeDepth.value).toBeCloseTo(2.6);
  water.light.settle(new Vector3(5, -2.6, 0), 7);
  expect(seaEyeDepth.value).toBeCloseTo(6.6);
  water.light.settle(new Vector3(40, -2.6, 0), 3);
  expect(seaEyeDepth.value).toBe(3);
  water.dispose();
});

it('bends the sun as the surface does, so that no ray in the water lies flat', () => {
  const water = setup();
  const { seaBeam, seaDirect } = water.light.uniforms;
  water.light.aim(new Vector3(0, 1, 0), 1);
  expect(seaBeam.value.y).toBeCloseTo(-1);
  for (const height of [0.02, 0.2, 0.6]) {
    const across = Math.sqrt(1 - height * height);
    water.light.aim(new Vector3(across, height, 0), 0.5);
    expect(seaBeam.value.length()).toBeCloseTo(1);
    // Light comes from the sun's side and never slants further than the critical angle.
    expect(seaBeam.value.x).toBeLessThan(0);
    expect(-seaBeam.value.x).toBeCloseTo(Math.min(0.72, across / 1.333));
    expect(seaBeam.value.y).toBeLessThan(-0.6);
  }
  expect(seaDirect.value).toBe(0.5);
  water.dispose();
});
