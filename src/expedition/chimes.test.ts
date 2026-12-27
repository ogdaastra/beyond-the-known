import { Color, PerspectiveCamera } from 'three';
import { expect, it, vi } from 'vitest';
import type { AudioCueId, GameServices, Looming, PlayOptions, Vec3 } from '../contracts';
import { audioCueId, moduleDefinitionSchema } from '../contracts';
import type { Pane } from '../core/panes';
import { breathing, pipes, Swinging } from './chime-swing';
import { Chimes, pushed } from './chimes';
import { Habitats, type Ground } from './habitats';
import { buzzing, shakes, Shudder } from './shudder';

const DT = 1 / 60;
const roar = audioCueId('giant_roar');

/** A sea with nothing in it but what a test puts there. */
function stage() {
  const camera = new PerspectiveCamera();
  const played: { cue: string; options?: PlayOptions }[] = [];
  const heard: ((event: { cue: AudioCueId; position: Vec3 | null }) => void)[] = [];
  const clock = { elapsed: 0, paused: false };
  const services = {
    clock,
    sky: { gust: 0, wind: 0, drift: [1, 0] },
    render: { camera, add: vi.fn(), remove: vi.fn() },
    world: { sampleWater: () => ({ submerged: true, depth: 9, surfaceY: 0, current: null }) },
    bus: {
      on: (name: string, tell: (typeof heard)[number]) => {
        if (name === 'audio:cue') heard.push(tell);
        return () => undefined;
      },
    },
    audio: {
      unlocked: true,
      play: (cue: string, options?: PlayOptions) => {
        played.push({ cue, ...(options && { options }) });
        return null;
      },
    },
  } as unknown as GameServices;
  return {
    ...{ services, camera, clock, played },
    roar: (position: Vec3) => {
      for (const tell of heard) tell({ cue: roar, position });
    },
    count: (name: string) => played.filter(({ cue }) => cue.startsWith(name)).length,
  };
}

/** Notes in ten minutes of water that moves like this. */
function notes(push: (t: number) => readonly [number, number]) {
  const swing = new Swinging();
  const struck: { pipe: number; force: number; at: number }[] = [];
  for (let t = 0; t < 600; t += DT)
    for (const strike of swing.step(DT, push(t))) struck.push({ ...strike, at: t });
  return {
    ...{ swing, struck },
    minute: struck.length / 10,
    force: struck.reduce((sum, { force }) => sum + force, 0) / Math.max(1, struck.length),
  };
}

it('hangs still in dead water, tinkles in calm water, and thrashes in a wake', () => {
  expect(notes(() => [0, 0]).struck).toHaveLength(0);
  const calm = notes((t) => breathing(t, 3, 0));
  expect(calm.minute).toBeGreaterThan(6);
  expect(calm.minute).toBeLessThan(26);
  // There are times when nobody would know that it is there.
  expect(calm.struck.some(({ at }, i) => at - (calm.struck[i - 1]?.at ?? 0) > 10)).toBe(true);
  expect(new Set(calm.struck.map(({ pipe }) => pipe)).size).toBe(pipes.length);
  const wake = notes((t) => [2.4 * Math.sin(t * 3.3), 1.8 * Math.sin(t * 4.7)]);
  expect(wake.minute).toBeGreaterThan(4 * calm.minute);
  expect(wake.force).toBeGreaterThan(2 * calm.force);
  for (const { swing } of [calm, wake])
    for (const { x, z } of [swing.disc, ...swing.hung]) expect(Math.hypot(x, z)).toBeLessThan(0.8);
});

it('is pushed by what is near and fast', () => {
  expect(pushed(4, 6)).toBeGreaterThan(pushed(12, 6));
  expect(pushed(8, 5)).toBeGreaterThan(pushed(8, 1.5));
  for (const nothing of [pushed(2, 0.2), pushed(60, 9), pushed(2, 300)]) expect(nothing).toBe(0);
});

const files = import.meta.glob<unknown[]>('../../content/modules/*.json', {
  eager: true,
  import: 'default',
});
const modules = Object.values(files)
  .flat()
  .map((entry) => moduleDefinitionSchema.parse(entry));
function hung(around: Partial<ConstructorParameters<typeof Chimes>[1]> = {}) {
  const set = stage();
  const habitats = new Habitats(
    modules,
    () => 10,
    () => 0,
    [],
  );
  const flat: Ground = {
    ...{ heightAt: () => -20, depthAt: () => 9 },
    ...{ blocked: () => false, sites: () => [] },
  };
  const build = (id: string, at: Vec3) => {
    const eye: Vec3 = [0, -18.4, 0];
    const way = at.map((value, i) => value - (eye[i] ?? 0)) as [number, number, number];
    const long = Math.hypot(...way);
    const look: Vec3 = [way[0] / long, way[1] / long, way[2] / long];
    const found = habitats.propose(
      habitats.module(id),
      { eye, look, feet: [0, -20, 0], reach: 12, turns: 0 },
      flat,
    );
    expect(found.problem, id).toBeNull();
    return habitats.add(found);
  };
  build('hab_room', [6, -20, 0]);
  build('hab_clanger', [0, -20, 6]);
  const chimes = new Chimes(habitats, {
    ...{ raised: () => true, looming: () => [], hull: () => null, roars: (cue) => cue === roar },
    ...around,
  });
  chimes.init(set.services);
  set.camera.position.set(0, -18.4, 0);
  const run = (seconds: number, each: (t: number) => void = () => undefined) => {
    for (let t = 0; t < seconds; t += DT) {
      set.clock.elapsed += DT;
      each(t);
      chimes.update(DT);
    }
  };
  return { ...set, run, chimes, habitats };
}
const beast = (at: Vec3, eye: Vec3): Looming => ({
  ...{ at, hush: [40, 10], mood: 'calm', minds: false },
  far: Math.max(0, Math.hypot(...at.map((value, i) => value - (eye[i] ?? 0))) - 3),
});

it('goes mad once when something large swims past, and again only much later', () => {
  let at: Vec3 = [-60, -14, 8];
  const set = hung({ looming: () => [beast(at, [0, -18.4, 0])] });
  // It lies there for a while.
  set.run(20);
  expect(set.count('clanger_wild')).toBe(0);
  const swims = (t: number) => (at = [-60 + 6 * t, -14, 8]);
  set.run(20, swims);
  expect(set.count('clanger_wild')).toBe(1);
  set.run(20, swims);
  expect(set.count('clanger_wild')).toBe(1);
  set.run(60, () => (at = [-60, -14, 8]));
  set.run(20, swims);
  expect(set.count('clanger_wild')).toBe(2);
});

it('only tinkles for their own hull, for a roar and for a hand', () => {
  let hull: Vec3 | null = null;
  const set = hung({ hull: () => hull });
  set.run(30);
  const calm = set.played.length;
  set.run(30, (t) => (hull = [-20 + 7 * (t % 6), -18, 3]));
  expect(set.played.length).toBeGreaterThan(calm + 3);
  hull = null;
  set.roar([0, -18, 20]);
  set.run(5);
  const [piece] = set.habitats.homes.flatMap(({ pieces }) =>
    pieces.filter(({ module }) => module === 'hab_clanger'),
  );
  if (!piece) throw new Error('It was not built');
  set.run(20);
  const before = set.played.length;
  set.chimes.brush(piece);
  set.run(3);
  expect(set.played.length).toBeGreaterThan(before + 1);
  expect(set.count('clanger_wild')).toBe(0);
  // It is words the first time, and then it is only notes.
  expect(set.played.filter(({ cue }) => cue === 'clanger')).toHaveLength(1);
});

const pane = (x: number, z: number): Pane => ({
  at: [x, 1.5, z],
  out: [Math.sign(x), Math.sign(z)],
  half: [0.6, 0.6],
});
it('picks the windows that face a roar', () => {
  const panes = [pane(-3, 0), pane(3, 0), pane(0, 3), pane(0, -3)];
  const [first] = buzzing(panes, [40, 0, 0], [0, 1.5, 0]);
  expect(first?.pane).toBe(panes[1]);
  expect(buzzing(panes, [40, 0, 0], [0, 1.5, 0])).toHaveLength(3);
  expect(shakes(10)).toBe(1);
  expect(shakes(50)).toBeLessThan(0.8);
  expect(shakes(100)).toBe(0);
});

it('shakes a home under a roar, and leaves everybody else alone', () => {
  const set = stage();
  set.camera.position.set(0, 1.5, 0);
  let home = true;
  const shudder = new Shudder(
    {
      shaken: () => (home ? { panes: [pane(3, 0), pane(-3, 0)], light: new Color() } : null),
      wall: (from, way, metres) => {
        const far = way[1] > 0 ? 2.6 - from[1] : way[1] < 0 ? from[1] : 3;
        const normal: Vec3 = [-way[0], -way[1], -way[2]];
        const point: Vec3 = [from[0] + way[0] * far, from[1] + way[1] * far, from[2]];
        return far < metres ? { point, normal, distance: far } : null;
      },
    },
    (cue) => cue === roar,
    () => false,
  );
  shudder.init(set.services);
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += DT) {
      set.clock.elapsed += DT;
      shudder.update(DT);
    }
  };
  // Far away, only one window minds.
  set.roar([72, 0, 0]);
  run(6);
  expect(set.played.map(({ cue }) => cue)).toEqual(['pane_buzz']);
  set.roar([16, 0, 0]);
  // The same roar, still going on.
  set.roar([16, 0, 0]);
  run(8);
  expect(set.count('pane_buzz_on')).toBe(2);
  expect(set.count('ceiling_sand')).toBe(1);
  const over = set.played.find(({ cue }) => cue === 'ceiling_sand')?.options?.position;
  expect(over?.[1]).toBeCloseTo(2.6, 1);
  const before = set.played.length;
  set.roar([200, 0, 0]);
  home = false;
  run(6);
  set.roar([16, 0, 0]);
  run(6);
  expect(set.played).toHaveLength(before);
  shudder.dispose();
});
