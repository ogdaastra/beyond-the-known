import type * as Three from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ACESFilmicToneMapping,
  Color,
  FogExp2,
  Mesh,
  MeshStandardMaterial,
  SRGBColorSpace,
} from 'three';
import { TypedEventBus } from '../core/event-bus';
import type { GameServices } from '../contracts';
import { seaHue, seaSight } from './sea-optics';
import { createRenderSystem, createThreeRenderService } from './three-render-service';

const resizeBuffer = vi.hoisted(() => vi.fn());
vi.mock('three', async (importOriginal) => {
  const three = await importOriginal<typeof Three>();
  return {
    ...three,
    WebGLRenderer: class {
      toneMappingExposure = 1;
      shadowMap = { enabled: false };
      info = { programs: [] };
      debug = { checkShaderErrors: true };
      state = { setMaterial: vi.fn(), setCullFace: vi.fn() };
      renderBufferDirect = vi.fn();
      setDrawingBufferSize = resizeBuffer;
      render = vi.fn();
      setOpaqueSort = vi.fn();
      getRenderTarget = () => null;
      setRenderTarget = vi.fn();
      getContext = () => ({ getExtension: () => null, getParameter: () => 'SwiftShader' });
      dispose = vi.fn();
    },
  };
});

function setup(clientWidth = 800, clientHeight = 400) {
  const disconnect = vi.fn();
  const browser = { devicePixelRatio: 3, addEventListener: vi.fn(), removeEventListener: vi.fn() };
  vi.stubGlobal('window', browser);
  vi.stubGlobal('location', { search: '' });
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn();
      disconnect = disconnect;
    },
  );
  const canvas = { clientWidth, clientHeight } as HTMLCanvasElement;
  const service = createThreeRenderService(canvas);
  return { service, browser, disconnect };
}
afterEach(() => {
  vi.unstubAllGlobals();
});

/** What lies flat. A hollow in the sea has its own shapes, which are there all the time. */
const planes = (root?: Three.Object3D) =>
  root?.children.filter(({ name }) => !name.startsWith('well-'));

describe('render baseline', () => {
  it('draws every display pixel above low, follows monitor changes and emits only real transitions', () => {
    const { service, browser, disconnect } = setup();
    const emit = vi.fn();
    const bus = new TypedEventBus();
    bus.emit = emit;
    service.connect(bus);
    const { renderer, camera } = service;
    expect(renderer.toneMapping).toBe(ACESFilmicToneMapping);
    expect(renderer.outputColorSpace).toBe(SRGBColorSpace);
    expect(camera.aspect).toBe(2);
    expect(resizeBuffer).toHaveBeenLastCalledWith(800, 400, 3);
    service.setQuality('low');
    service.setQuality('low');
    expect(camera.far).toBe(600);
    expect(renderer.shadowMap.enabled).toBe(false);
    expect(resizeBuffer).toHaveBeenLastCalledWith(800, 400, 1.5);
    expect(emit).toHaveBeenCalledExactlyOnceWith('engine:quality-changed', { preset: 'low' });
    browser.devicePixelRatio = 1;
    service.render();
    expect(resizeBuffer).toHaveBeenLastCalledWith(800, 400, 0.75);
    service.setQuality('high');
    expect(camera.far).toBe(3000);
    expect(renderer.shadowMap.enabled).toBe(true);
    service.dispose();
    expect(disconnect).toHaveBeenCalledOnce();
    expect(browser.removeEventListener).toHaveBeenCalledWith(
      'resize',
      browser.addEventListener.mock.calls[0]?.[1],
    );
  });
  it.each([
    [1920, 1080, 1, 0.75],
    [3840, 2160, 1, 0.375],
    [1440, 810, 1.5, 1],
    [810, 1440, 2, 1],
    [1280, 720, 1, 0.75],
  ] as const)(
    'keeps low within the 1080p workload at %i × %i and %f DPR',
    (width, height, ratio, expected) => {
      const { service, browser } = setup(width, height);
      browser.devicePixelRatio = ratio;
      service.setQuality('low');
      expect(resizeBuffer).toHaveBeenLastCalledWith(width, height, expected);
      expect(service.camera.aspect).toBeCloseTo(width / height);
      service.setQuality('high');
      expect(resizeBuffer).toHaveBeenLastCalledWith(width, height, ratio);
      service.dispose();
    },
  );
  it('sets half contrast at 150m, preserves authored hooks and releases the sky', () => {
    const { service } = setup();
    const sky = service.scene.getObjectByName('day-sky');
    if (!(sky instanceof Mesh) || !(service.scene.fog instanceof FogExp2))
      throw new Error('Missing atmosphere');
    const release = vi.fn();
    (sky as Mesh).geometry.addEventListener('dispose', release);
    expect(Math.exp(-((service.scene.fog.density * 150) ** 2))).toBeCloseTo(0.5);
    const standard = new MeshStandardMaterial();
    const authored = new MeshStandardMaterial();
    const custom = vi.fn();
    authored.onBeforeCompile = custom;
    const original = standard.customProgramCacheKey();
    const mesh = new Mesh(undefined, [standard, authored]);
    service.add(mesh);
    expect(standard.customProgramCacheKey()).not.toBe(original);
    expect(authored.onBeforeCompile === custom).toBe(true);
    service.dispose();
    expect(release).toHaveBeenCalledOnce();
    expect(service.scene.getObjectByName('day-sky')).toBeUndefined();
    expect(service.scene.fog).toBeNull();
  });
});

describe('water rendering', () => {
  it('follows the camera medium across reconnects, quality changes and teardown', () => {
    const { service } = setup();
    const first = new TypedEventBus();
    const bus = new TypedEventBus();
    service.connect(first);
    service.connect(bus);
    const fog = service.scene.fog;
    const sky = service.scene.getObjectByName('day-sky') as Three.Mesh<
      Three.BoxGeometry,
      Three.ShaderMaterial
    >;
    if (!(fog instanceof FogExp2)) throw new Error('Missing fog');
    const air = fog.clone();
    first.emit('player:medium-changed', { medium: 'water', depth: 1 });
    expect(fog.density).toBe(air.density);
    bus.emit('player:medium-changed', { medium: 'water', depth: 0.01 });
    service.setQuality('low');
    expect(fog.density).toBeGreaterThan(air.density);
    expect(fog.color.equals(air.color)).toBe(false);
    expect(sky.material.uniforms['underwater']?.value).toBe(true);
    bus.emit('player:medium-changed', { medium: 'air', depth: 0 });
    expect(fog.density).toBe(air.density);
    expect(fog.color.equals(air.color)).toBe(true);
    expect(sky.material.uniforms['underwater']?.value).toBe(false);
    service.dispose();
    bus.emit('player:medium-changed', { medium: 'water', depth: 1 });
    expect(fog.density).toBe(air.density);
  });

  it('keeps offshore haze in sync with air weather across immersion and quality changes', () => {
    const { service } = setup();
    const bus = new TypedEventBus();
    service.connect(bus);
    service.setWaterSurfaces([{ min: [-3200, -3200], max: [3200, 3200], surfaceY: 0 }]);
    const plane = service.scene.getObjectByName('water-surfaces')?.children[0] as Three.Mesh<
      Three.PlaneGeometry,
      Three.ShaderMaterial
    >;
    const { airFogScale, horizon } = plane.material.uniforms;
    const fog = service.scene.fog;
    if (!(fog instanceof FogExp2)) throw new Error('Missing fog');
    const base = fog.density;
    service.setWeather({ fogScale: 1.08, dusk: 0.45 });
    expect(airFogScale?.value).toBe(1.08);
    expect(horizon?.value).toEqual(fog.color);
    bus.emit('player:medium-changed', { medium: 'water', depth: 9 });
    service.setWeather({ fogScale: 0, dusk: 1 });
    service.setQuality('low');
    expect(airFogScale?.value).toBe(0.5);
    expect(service.camera.far).toBeGreaterThan(255 / 0.5);
    expect(horizon?.value).not.toEqual(fog.color);
    bus.emit('player:medium-changed', { medium: 'air', depth: 0 });
    expect(fog.density).toBeCloseTo(base * 0.5, 6);
    expect(horizon?.value).toEqual(fog.color);
    service.setWeather({ fogScale: 5 });
    expect(airFogScale?.value).toBe(4);
    service.dispose();
  });

  it('places shared planes in XZ and replaces footprints without leaking drawables', () => {
    const { service } = setup();
    const surfaces = [
      { min: [-5, -9], max: [3, 3], surfaceY: 1.5 },
      { min: [3, -9], max: [7, 3], surfaceY: 0 },
    ] as const;
    expect(service.scene.getObjectByName('water-surfaces')).toBeUndefined();
    service.setWaterSurfaces(surfaces);
    const group = service.scene.getObjectByName('water-surfaces');
    const plane = group?.children[0] as Three.Mesh<Three.PlaneGeometry, Three.ShaderMaterial>;
    const second = group?.children[1] as Three.Mesh;
    expect(plane.position.toArray()).toEqual([-1, 1.5, -3]);
    expect(plane.scale.toArray()).toEqual([8, 1, 12]);
    expect(plane.geometry.getAttribute('normal').getY(0)).toBeCloseTo(1);
    expect(plane.geometry).toBe(second.geometry);
    expect(plane.material).toBe(second.material);
    expect(plane.material.forceSinglePass).toBe(true);
    const geometry = vi.fn();
    const material = vi.fn();
    plane.geometry.addEventListener('dispose', geometry);
    plane.material.addEventListener('dispose', material);
    service.setQuality('low');
    expect(plane.material.uniforms['detail']?.value).toBe(false);
    service.setQuality('high');
    expect(plane.material.uniforms['detail']?.value).toBe(true);
    service.setWaterSurfaces([surfaces[1]]);
    expect(planes(group)).toHaveLength(1);
    service.setWaterSurfaces([]);
    expect(service.scene.getObjectByName('water-surfaces')).toBeUndefined();
    expect(geometry).not.toHaveBeenCalled();
    service.dispose();
    expect(geometry).toHaveBeenCalledOnce();
    expect(material).toHaveBeenCalledOnce();
  });
});

it('uses camera entry, smooths dive bands and restores exposure across exits and reconnects', () => {
  const { service } = setup();
  const { renderer, scene } = service;
  const fog = scene.fog;
  if (!(fog instanceof FogExp2)) throw new Error('Missing fog');
  const bus = new TypedEventBus();
  const dive = (depth: number) => {
    bus.emit('player:dive-changed', { depth, breath: 0.7, phase: 'submerged' });
  };
  service.connect(bus);
  renderer.toneMappingExposure = 1.25;
  const air = fog.density;
  dive(20);
  service.advanceWeather(1);
  expect(fog.density).toBe(air);
  bus.emit('player:medium-changed', { medium: 'water', depth: 0 });
  const surface = fog.density;
  dive(20);
  service.advanceWeather(0.05);
  const partial = renderer.toneMappingExposure;
  expect(partial).toBeLessThan(1.25);
  service.advanceWeather(0.05);
  expect(fog.density).toBeGreaterThan(surface);
  service.setQuality('low');
  expect(renderer.toneMappingExposure).toBeLessThan(partial);
  expect(renderer.toneMappingExposure).toBeCloseTo(1.25 * (1 - (0.62 * 20) / 29));
  const deep = fog.density;
  dive(NaN);
  service.setWeather({ fogScale: 2 });
  expect(fog.density).toBe(deep);
  dive(2);
  expect(fog.density).toBeLessThan(deep);
  bus.emit('player:medium-changed', { medium: 'air', depth: 0 });
  dive(8);
  expect(renderer.toneMappingExposure).toBe(1.25);
  expect(fog.density).toBe(air * 2);
  bus.emit('player:medium-changed', { medium: 'water', depth: 20 });
  expect(fog.density).toBe(deep);
  const next = new TypedEventBus();
  service.connect(next);
  expect(renderer.toneMappingExposure).toBe(1.25);
  next.emit('player:medium-changed', { medium: 'water', depth: 0 });
  dive(20);
  expect(fog.density).toBe(surface);
  service.dispose();
  next.emit('player:dive-changed', { depth: 20, phase: 'submerged', breath: 1 });
  expect(renderer.toneMappingExposure).toBe(1.25);
});

it.each([0, 2, 5, 12, 35, 50, 90])(
  'gives haze with a single colour the look of the water at %i metres',
  (depth) => {
    const { service } = setup();
    const bus = new TypedEventBus();
    service.connect(bus);
    service.setQuality('low');
    bus.emit('player:medium-changed', { medium: 'water', depth });
    const fog = service.scene.fog;
    if (!(fog instanceof FogExp2)) throw new Error('Missing fog');
    expect(Math.exp(-((fog.density * seaSight(depth)) ** 2))).toBeCloseTo(0.5);
    const hue = seaHue(depth, new Color()).multiplyScalar(0.8);
    expect(fog.color.toArray()).toEqual(
      hue.toArray().map((level): unknown => expect.closeTo(level, 6)),
    );
    const sky = service.scene.getObjectByName('day-sky') as Three.Mesh<
      Three.BoxGeometry,
      Three.ShaderMaterial
    >;
    expect(sky.material.uniforms['seaEyeDepth']?.value).toBeCloseTo(depth);
    service.dispose();
  },
);

vi.mock('./debug-menu', () => ({ installDebugMenu: () => () => {} }));

it('binds stable world footprints once and clears them for worlds without water', async () => {
  const { service } = setup();
  const system = createRenderSystem(service);
  const bus = new TypedEventBus();
  const read = vi.fn(() => [{ min: [-2, 1], max: [8, 5], surfaceY: 3 }] as const);
  const world = {
    get waterSurfaces() {
      return read();
    },
  };
  await system.init?.({ bus, world } as unknown as GameServices);
  system.update?.(1 / 60, 0);
  system.update?.(1 / 60, 0);
  expect(read).toHaveBeenCalledOnce();
  const root = service.scene.getObjectByName('water-surfaces');
  expect(planes(root)).toHaveLength(1);
  expect(root?.children[0]?.position.toArray()).toEqual([3, 3, 3]);
  system.dispose?.();
  expect(root?.parent).toBeNull();

  const dry = setup().service;
  dry.setWaterSurfaces(read());
  const range = createRenderSystem(dry);
  await range.init?.({ bus, world: {} } as unknown as GameServices);
  expect(dry.scene.getObjectByName('water-surfaces')).toBeUndefined();
  range.dispose?.();
});

it('applies basin weather once per motion setting and reflects the air horizon in water', async () => {
  const { service } = setup();
  let reduced = true;
  const system = createRenderSystem(service, () => reduced);
  const weather = vi.spyOn(service, 'setWeather');
  const bus = new TypedEventBus();
  const world = { waterSurfaces: [{ min: [0, 0], max: [2, 2], surfaceY: 0 }] };
  await system.init?.({ bus, world, clock: { paused: true } } as unknown as GameServices);
  system.update?.(0.1, 0);
  expect(service.scene.getObjectByName('air-motes')).toBeUndefined();
  const plane = service.scene.getObjectByName('water-surfaces')?.children[0] as Three.Mesh<
    Three.PlaneGeometry,
    Three.ShaderMaterial
  >;
  const reflection: unknown = plane.material.uniforms['horizon']?.value;
  const tint = service.scene.fog?.color.clone();
  expect(tint?.getHex()).not.toBe(0xdfe8dd);
  expect(reflection).toEqual(tint);
  reduced = false;
  system.update?.(0.1, 0);
  system.update?.(0.1, 0);
  expect(weather).toHaveBeenCalledTimes(2);
  expect(service.scene.getObjectByName('air-motes')?.visible).toBe(true);
  bus.emit('player:medium-changed', { medium: 'water', depth: 2 });
  expect(reflection).toEqual(tint);
  expect(service.scene.fog?.color).not.toEqual(tint);
  system.dispose?.();
});
