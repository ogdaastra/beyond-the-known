import type * as Three from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ACESFilmicToneMapping, FogExp2, Mesh, MeshStandardMaterial, SRGBColorSpace } from 'three';
import type { EventBus } from '../contracts';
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
    service.connect({ emit } as unknown as EventBus);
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
