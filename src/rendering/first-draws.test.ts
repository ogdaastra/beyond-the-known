import {
  BoxGeometry,
  DirectionalLight,
  Fog,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  type Object3D,
  type WebGLRenderer,
} from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { createFirstDraws, createSolo, strangers } from './first-draws';
import { createTurns } from './turns';

afterEach(() => {
  vi.restoreAllMocks();
});

it('draws a few things by themselves, with the lights and the air of their scene', () => {
  const scene = new Scene();
  scene.fog = new Fog(0x123456);
  const sun = new DirectionalLight();
  const off = new DirectionalLight();
  off.visible = false;
  const home = new Group();
  home.visible = false;
  const child = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
  const part = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
  part.visible = false;
  part.layers.set(4);
  part.add(child);
  const crowd = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 3);
  crowd.count = 0;
  home.add(part, crowd);
  scene.add(sun, off, home, new Mesh(new BoxGeometry(), new MeshBasicMaterial()));
  const camera = new PerspectiveCamera();
  const render = vi.fn((alone: Scene) => {
    expect(alone.children).toEqual([sun, part, crowd]);
    expect(alone.fog).toBe(scene.fog);
    expect([part.visible, part.frustumCulled, part.children.length]).toEqual([true, false, 0]);
    expect(part.layers.test(camera.layers)).toBe(true);
    expect(crowd.count).toBe(1);
  });
  const solo = createSolo(
    {
      render,
      getRenderTarget: () => null,
      setRenderTarget: vi.fn(),
    } as unknown as WebGLRenderer,
    scene,
    camera,
  );
  solo.show([part, crowd]);
  expect(render).toHaveBeenCalledTimes(1);
  expect(solo.has(render.mock.calls[0]?.[0])).toBe(true);
  expect(solo.has(scene)).toBe(true);
  expect(solo.has(new Scene())).toBe(false);
  // Everything is as it was.
  expect([part.visible, part.frustumCulled, part.children, part.parent]).toEqual([
    false,
    true,
    [child],
    home,
  ]);
  expect(part.layers.test(camera.layers)).toBe(false);
  expect(crowd.count).toBe(0);
  expect(sun.parent).toBe(scene);
});

it('finds one of each kind that has a new shader or none yet', () => {
  const [old, late] = [{}, {}];
  const [familiar, fresh, twin, bare] = [0, 1, 2, 3].map(() => new MeshBasicMaterial());
  const programs = new Map<unknown, unknown>([
    [familiar, old],
    [fresh, late],
    [twin, late],
  ]);
  const scene = new Scene();
  const [, first, , , none] = [familiar, fresh, fresh, twin, bare, bare].map((material) => {
    const mesh = new Mesh(new BoxGeometry(), material);
    scene.add(mesh);
    return mesh;
  });
  const renderer = {
    properties: { get: (material: unknown) => ({ currentProgram: programs.get(material) }) },
  } as unknown as WebGLRenderer;
  expect(strangers(renderer, scene, new Set([old]))).toEqual([first, none]);
});

it('draws with each shader once it is there, and leaves a busy driver alone', () => {
  const [soon, late] = [0, 1].map(() => new Mesh(new BoxGeometry(), new MeshBasicMaterial()));
  if (!soon || !late) throw new Error('no meshes');
  const there = new Set<unknown>([soon.material]);
  const order: string[] = [];
  const [SIGNALED, WAITING] = [1, 2];
  let state = WAITING;
  const gl = {
    SIGNALED,
    fenceSync: () => ({}),
    getSyncParameter: () => state,
    deleteSync: vi.fn(),
    flush: vi.fn(),
  };
  const programs = new Map(
    [soon, late].map(({ material }) => [
      material as unknown,
      {
        isReady: () => there.has(material),
        getUniforms: () => order.push('asked'),
        getAttributes: vi.fn(),
      },
    ]),
  );
  const renderer = {
    getContext: () => gl,
    properties: { get: (material: unknown) => ({ currentProgram: programs.get(material) }) },
  } as unknown as WebGLRenderer;
  const show = vi.fn((parts: readonly Object3D[]) => order.push(`drawn ${String(parts.length)}`));
  const draws = createFirstDraws(
    renderer,
    { show, has: () => true, dispose: vi.fn() },
    createTurns(renderer),
    { begin: () => order.push('begin'), exercise: () => 0 },
  );
  draws.owe(new Group());
  draws.owe(soon);
  draws.owe(late);
  draws.advance();
  expect(show.mock.calls).toEqual([[[soon]]]);
  // Each question waits for the draws before it, so there is none after them.
  expect(order).toEqual(['begin', 'asked', 'drawn 1']);
  there.add(late.material);
  draws.advance();
  expect(show).toHaveBeenCalledTimes(1);
  state = SIGNALED;
  draws.advance();
  expect(show.mock.calls[1]).toEqual([[late]]);
  // It has been drawn with before, so once is enough.
  draws.owe(soon);
  draws.advance();
  expect(show).toHaveBeenCalledTimes(2);
  expect(gl.deleteSync).toHaveBeenCalledTimes(2);
});

it('does not wait for ever for a driver that never says that it is done', () => {
  const now = vi.spyOn(performance, 'now').mockReturnValue(0);
  const parts = [0, 1].map(() => new Mesh(new BoxGeometry(), new MeshBasicMaterial()));
  const programs = new Map(
    parts.map(({ material }) => [
      material as unknown,
      { isReady: () => true, getUniforms: vi.fn(), getAttributes: vi.fn() },
    ]),
  );
  const show = vi.fn();
  const renderer = {
    getContext: () => ({
      fenceSync: () => ({}),
      getSyncParameter: () => 0,
      SIGNALED: 1,
      deleteSync: vi.fn(),
      flush: vi.fn(),
    }),
    properties: { get: (material: unknown) => ({ currentProgram: programs.get(material) }) },
  } as unknown as WebGLRenderer;
  const draws = createFirstDraws(
    renderer,
    { show, has: () => true, dispose: vi.fn() },
    createTurns(renderer),
  );
  for (const part of parts) {
    draws.owe(part);
    draws.advance();
  }
  expect(show).toHaveBeenCalledTimes(1);
  now.mockReturnValue(30_000);
  draws.advance();
  expect(show).toHaveBeenCalledTimes(2);
});

it('draws one after the other while somebody looks on, and the short ones when nothing else waits', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
  const parts = [0, 1, 2].map(() => new Mesh(new BoxGeometry(), new MeshBasicMaterial()));
  const programs = new Map(
    parts.map(({ material }) => [
      material as unknown,
      { isReady: () => true, getUniforms: vi.fn(), getAttributes: vi.fn() },
    ]),
  );
  const renderer = {
    getContext: () => ({
      fenceSync: () => ({ done: performance.now() + 60 }),
      getSyncParameter: ({ done }: { done: number }) => (performance.now() >= done ? 1 : 0),
      SIGNALED: 1,
      deleteSync: vi.fn(),
      flush: vi.fn(),
    }),
    properties: { get: (material: unknown) => ({ currentProgram: programs.get(material) }) },
  } as unknown as WebGLRenderer;
  const order: string[] = [];
  let shorts = 2;
  const turns = createTurns(renderer);
  turns.begin();
  const draws = createFirstDraws(
    renderer,
    {
      show: (some) => order.push(`${String(some.length)} drawn`),
      has: () => true,
      dispose: vi.fn(),
    },
    turns,
    {
      begin: vi.fn(),
      exercise: (most) => {
        expect(most).toBe(1);
        if (!shorts) return 0;
        shorts--;
        order.push('short');
        return 1;
      },
    },
  );
  for (const part of parts) draws.owe(part);
  const all = draws.finish();
  await vi.advanceTimersByTimeAsync(50);
  expect(order).toEqual(['1 drawn']);
  await vi.advanceTimersByTimeAsync(1000);
  await all;
  expect(order).toEqual(['1 drawn', '1 drawn', '1 drawn', 'short', 'short']);
  vi.useRealTimers();
});
