import {
  type Mesh,
  type BufferGeometry,
  type ShaderMaterial,
  Color,
  DataTexture,
  Matrix4,
  Scene,
  Vector3,
} from 'three';
import { expect, it } from 'vitest';
import { createSeaLight, joined } from './sea-light';
import { lamp } from './dive-light';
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

it('takes pieces of water that carry on at one level for one', () => {
  const [lake, south, north] = [
    { min: [-172, 276], max: [-126, 330], surfaceY: 14 },
    { min: [-900, -900], max: [900, 26], surfaceY: 0 },
    { min: [-900, 26], max: [900, 900], surfaceY: 0 },
  ] as const;
  expect(joined([lake, south, north])).toEqual([
    lake,
    { min: [-900, -900], max: [900, 900], surfaceY: 0 },
  ]);
  // Not at another level, nor past a gap, nor where the ends do not meet.
  for (const other of [
    { ...north, surfaceY: 1 },
    { ...north, min: [-900, 27] },
    { ...north, max: [800, 900] },
  ] as const)
    expect(joined([south, other])).toEqual([south, other]);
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

it('keeps the first lake separate from the highest remaining water, including after replacement', () => {
  const light = createSeaLight();
  const pool = (surfaceY: number) => ({ min: [-7, -7], max: [7, 7], surfaceY }) as const;
  const { seaTop, seaRestTop, seaEyeDepth } = light.uniforms;
  const eye = new Vector3(0, -1, 0);
  light.replace([pool(14), pool(-3), pool(0)]);
  expect(seaTop.value).toBe(14);
  expect(seaRestTop.value).toBe(0);
  light.settle(eye, 1);
  expect(seaEyeDepth.value).toBe(15);
  light.replace([pool(-2), pool(3), pool(1)]);
  expect(seaRestTop.value).toBe(3);
  light.settle(eye, 1);
  expect(seaEyeDepth.value).toBe(4);
  light.replace([pool(-2)]);
  expect(seaRestTop.value).toBeLessThan(-512);
  light.dispose();
});

it('shares depth, shaft and beam coefficients and clears them for a dry eye below sea level', () => {
  const light = createSeaLight();
  const eye = new Vector3(0, -40, 0);
  light.replace([{ min: [-8, -8], max: [8, 8], surfaceY: 0 }]);
  const {
    seaEyeLoss,
    seaEyeDepth,
    seaShaftPower,
    seaGlarePower,
    seaLampPower,
    seaSun,
    deepZone,
    localLight,
  } = light.uniforms;
  const loss = seaEyeLoss.value;
  deepZone.value = 1;
  localLight.value.set(0, -40, 0, 1);
  seaSun.value = 0;
  seaLampPower.value = 2;
  light.settle(eye, 39);
  expect(seaEyeDepth.value).toBe(40);
  expect(seaEyeLoss.value).toBe(loss);
  expect(loss.toArray()).toEqual([0.15 * 1.22, 0.066 * 1.22, 0.056 * 1.22]);
  expect(seaShaftPower.value).toBeCloseTo((0.6 + 0.66) * Math.exp(-1.6), 7);
  expect(seaGlarePower.value).toBeCloseTo(1.6 * (1 - 0.85 * 0.6 * Math.exp(-2.8)), 7);
  localLight.value.x = 20;
  light.settle(eye, 40);
  expect(seaShaftPower.value).toBeCloseTo(0.6 * Math.exp(-1.6), 7);
  seaLampPower.value = 0;
  light.settle(eye, 0);
  expect(seaEyeDepth.value).toBe(0);
  expect(loss.toArray()).toEqual([0.112, 0.033, 0.036]);
  expect(seaShaftPower.value).toBe(0);
  expect(seaGlarePower.value).toBe(0);
  light.dispose();
});

it('lights what is close by only while a lamp is lit', () => {
  const light = createSeaLight();
  const { seaLampPower, seaLampNear } = light.uniforms;
  light.replace([{ min: [-8, -8], max: [8, 8], surfaceY: 0 }]);
  const near = (power: number) => {
    seaLampPower.value = power;
    light.settle(new Vector3(0, -40, 0), 40);
    return seaLampNear.value;
  };
  expect(near(95 / 110)).toBe(1);
  expect(near(9)).toBe(1);
  expect(near(0)).toBe(0);
  // The cone in front of the eye goes by it.
  expect(lamp).toMatch(/seaLampNear \* cone;/);
  light.dispose();
});

it('knows how steeply one has to look up through the surface to see past it', () => {
  const water = setup();
  const flat = Math.tan(Math.acos(1 / 1.333));
  const map = new DataTexture(new Uint8Array([128, 128, 0, 0, 178, 128, 0, 0]), 2, 1);
  water.setRippleMap(map);
  const calm = water.window(9);
  expect(calm).toBeGreaterThan(0.4);
  expect(calm).toBeLessThan(flat);
  // Ripples tilt it towards the eye, and so do the rings of rain close by.
  water.setWeather(0.8, 0);
  expect(water.window(9)).toBeLessThan(calm);
  water.setWeather(0, 0.5);
  expect(water.window(3)).toBeLessThan(0.13);
  expect(water.window(30)).toBeCloseTo(calm);
  water.setWeather(0, 0);
  // Right under it, or in a cabin that stands in it, there is no telling.
  expect(water.window(0.5)).toBe(0);
  water.setDryRoom(new Matrix4());
  expect(water.window(9)).toBe(0);
  water.dispose();
});
