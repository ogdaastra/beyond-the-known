import type * as Three from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ACESFilmicToneMapping, FogExp2, Mesh, MeshStandardMaterial, SRGBColorSpace } from 'three';
import { TypedEventBus } from '../core/event-bus';
import { createThreeRenderService } from './three-render-service';

const resizeBuffer = vi.hoisted(() => vi.fn());
vi.mock('three', async (importOriginal) => {
  const three = await importOriginal<typeof Three>();
  return {
    ...three,
    WebGLRenderer: class {
      shadowMap = { enabled: false };
      setDrawingBufferSize = resizeBuffer;
      render = vi.fn();
      dispose = vi.fn();
    },
  };
});

function setup() {
  const disconnect = vi.fn();
  const browser = { devicePixelRatio: 3, addEventListener: vi.fn(), removeEventListener: vi.fn() };
  vi.stubGlobal('window', browser);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn();
      disconnect = disconnect;
    },
  );
  const canvas = { clientWidth: 800, clientHeight: 400 } as HTMLCanvasElement;
  const service = createThreeRenderService(canvas);
  return { service, browser, disconnect };
}
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('render baseline', () => {
  it('caps DPR, follows monitor changes and emits only real transitions', () => {
    const { service, browser, disconnect } = setup();
    const emit = vi.fn();
    const bus = new TypedEventBus();
    bus.emit = emit;
    service.connect(bus);
    const { renderer, camera } = service;
    expect(renderer.toneMapping).toBe(ACESFilmicToneMapping);
    expect(renderer.outputColorSpace).toBe(SRGBColorSpace);
    expect(camera.aspect).toBe(2);
    expect(resizeBuffer).toHaveBeenLastCalledWith(800, 400, 2);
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
    expect(fog.color.getHex()).toBe(0x0b182a);
    expect(sky.material.uniforms['underwater']?.value).toBe(true);
    bus.emit('player:medium-changed', { medium: 'air', depth: 0 });
    expect(fog.density).toBe(air.density);
    expect(fog.color.equals(air.color)).toBe(true);
    expect(sky.material.uniforms['underwater']?.value).toBe(false);
    service.dispose();
    bus.emit('player:medium-changed', { medium: 'water', depth: 1 });
    expect(fog.density).toBe(air.density);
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
    expect(group?.children).toHaveLength(1);
    service.setWaterSurfaces([]);
    expect(service.scene.getObjectByName('water-surfaces')).toBeUndefined();
    expect(geometry).not.toHaveBeenCalled();
    service.dispose();
    expect(geometry).toHaveBeenCalledOnce();
    expect(material).toHaveBeenCalledOnce();
  });
});
