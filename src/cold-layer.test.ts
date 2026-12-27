import { PerspectiveCamera } from 'three';
import { expect, it, vi } from 'vitest';
import { ColdLayer, TIP } from './cold-layer';
import type { GameServices, Looming, Vec3 } from './contracts';
import { Strata } from './world/strata';

const [x, z] = [40, 700];
const hunter = (y: number, more: Partial<Looming> = {}): Looming => ({
  ...{ at: [x + 20, y, z] as Vec3, far: 20, hush: [60, 28] as const },
  ...{ mood: 'warning' as const, minds: true, ...more },
});

function dive(bed = -130, rated = 200) {
  const camera = new PerspectiveCamera();
  const said: string[] = [];
  const news: string[] = [];
  const lid = vi.fn();
  let near: Looming[] = [];
  const layer = new ColdLayer({ lid, remark: (text) => said.push(text) }, new Strata(() => bed), {
    looming: () => near,
    out: () => true,
  });
  layer.init({
    render: { camera },
    clock: { paused: false },
    survival: { rated },
    world: { sampleWater: () => ({ submerged: true }) },
    bus: {
      on: () => () => undefined,
      emit: (name: string, { text }: { text?: string }) => news.push(text ?? name),
    },
  } as unknown as GameServices);
  return {
    ...{ said, news },
    much: () => (lid.mock.lastCall?.[0] as { much: number }).much,
    go: (y: number, looming: Looming[] = [], seconds = 1) => {
      near = looming;
      camera.position.set(x, y, z);
      for (let t = 0; t < seconds; t += 0.25) layer.update(0.25);
    },
  };
}

it('puts a lid on the sea above, and less and less of one further down', () => {
  const { go, much, said } = dive();
  go(-25);
  expect(much()).toBe(0);
  go(-46);
  expect(much()).toBeGreaterThan(0.9);
  expect(said).toHaveLength(1);
  go(-68);
  expect(much()).toBeLessThan(0.8);
  // Through it again and again: it has been said.
  go(-25);
  go(-46);
  expect(said).toHaveLength(1);
});

it('says once in a chase that they could dive out of hearing', () => {
  const { go, news } = dive();
  go(-25, [hunter(-22, { mood: 'wary' })]);
  expect(news).toEqual([]);
  go(-25, [hunter(-22)], 20);
  expect(news).toEqual(['water:cold-layer', TIP]);
  go(-25, [], 12);
  go(-25, [hunter(-22, { mood: 'striking' })]);
  expect(news).toHaveLength(4);
});

it('says nothing where it would not help', () => {
  const quiet = (y: number, who: Looming, bed?: number, rated?: number) => {
    const { go, news } = dive(bed, rated);
    go(y, [who], 3);
    return news;
  };
  // It is on the other side of it, or harmless, or a small thing on its own patch.
  expect(quiet(-25, hunter(-60))).toEqual([]);
  expect(quiet(-25, hunter(-22, { minds: false }))).toEqual([]);
  expect(quiet(-25, hunter(-22, { hush: [15, 7] }))).toEqual([]);
  // Too far down, no water under it, or deeper than what they wear can bear.
  expect(quiet(-5, hunter(-8))).toEqual([]);
  expect(quiet(-25, hunter(-22), -41)).toEqual([]);
  expect(quiet(-25, hunter(-22), -130, 40)).toEqual([]);
});
