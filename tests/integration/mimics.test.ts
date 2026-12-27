import { describe, expect, it } from 'vitest';
import type { GameEventMap, Vec3 } from '../../src/contracts';
import { DAY } from '../../src/wildlife/repertoire';
import { apart } from '../../src/wildlife/sea';
import { creatures, stage } from './sea-stage';

const posts = creatures.find(({ habit }) => habit === 'does_impressions')?.grounds ?? [];
const NIGHT = 1010;

/** Somebody `off` metres from the first of them, up in the water, and what they do there. */
async function near(off: number, hour: number) {
  const [x = 0, y = 0, z = 0] = posts[0]?.at ?? [];
  const eye: [number, number, number] = [x + off, y + 3, z];
  const here = await stage(eye, hour, 60);
  const [one] = here.mimics.each;
  if (!one) throw new Error('Nobody lives there');
  const { bus, sky } = here.services as unknown as {
    bus: { emit<K extends keyof GameEventMap>(name: K, news: GameEventMap[K]): void };
    sky: { seconds: number };
  };
  const copies = () => here.heard.filter(({ name }) => /^copy_(?!gulp)/.test(name));
  const go = (seconds: number, until = () => false) => {
    for (let t = 0; t < seconds; t += 0.1) {
      here.camera.position.set(...eye);
      here.step(0.1);
      if (until()) return true;
    }
    return false;
  };
  const whistle = (call: 'rising' | 'falling') => {
    const position: Vec3 = [...eye];
    bus.emit('player:whistled', { call, position, open: true, under: true });
    bus.emit('player:called', { call, position, open: true, under: true });
  };
  return { here, one, eye, bus, sky, copies, go, whistle };
}

describe('whoever does impressions', () => {
  it('has a place of its own for each, a good way from the next', () => {
    expect(posts.length).toBeGreaterThan(10);
    for (const [i, a] of posts.entries())
      for (const b of posts.slice(i + 1)) expect(apart(a.at, b.at)).toBeGreaterThan(90);
  });

  it('performs a night or two after it heard somebody, and never on the same day', async () => {
    const { one, sky, copies, go, whistle, eye, here } = await near(40, 300);
    whistle('rising');
    go(1);
    expect(here.mimics.repertoire.empty).toBe(false);
    sky.seconds = NIGHT;
    expect(go(200, () => copies().length > 0)).toBe(false);
    sky.seconds = NIGHT + 2 * DAY;
    expect(go(260, () => copies().length > 2)).toBe(true);
    for (const { name, at } of copies()) {
      expect(name).toMatch(/^copy_rising/);
      expect(apart(at, one.home)).toBeLessThan(1);
      expect(apart(at, eye)).toBeGreaterThan(30);
    }
    // The words for it come once.
    expect(copies().map(({ name }) => name)).toEqual([
      ...['copy_rising', 'copy_rising_on', 'copy_rising_on'],
    ]);
    expect(here.mimics.repertoire.times('rising')).toBe(1);
  }, 20_000);

  it('holds out its fins and its lights for a hum, and drops everything for a motor', async () => {
    const { one, sky, copies, go, bus, here, eye } = await near(40, 300);
    const load = (noise: number) => {
      bus.emit('engine:load', { engine: 'manta', load: noise, noise });
    };
    load(0.6);
    go(8);
    load(0);
    sky.seconds = NIGHT + 2 * DAY;
    expect(go(200, () => one.mood === 'calling')).toBe(true);
    go(4);
    expect(copies()[0]?.name).toBe('copy_manta');
    expect(one.pose.open).toBeGreaterThan(0.9);
    expect(one.pose.tips).toBeGreaterThan(0.9);
    // Somebody comes closer in a hurry, and then waits.
    eye[0] -= 20;
    const { visitor } = here.living.sea;
    const rush = () => (visitor.noise = 1);
    for (let i = 0; i < 6; i++) {
      go(0.1);
      rush();
      one.update(here.living.sea, 0.1, eye, () => null);
    }
    expect(one.mood).toBe('hushed');
    go(1);
    expect(one.pose.tips).toBeLessThan(0.05);
    expect(one.pose.up).toBeLessThan(0.1);
    expect(go(40, () => one.mood === 'calling')).toBe(true);
  }, 20_000);

  it('does at once what somebody does right beside it, and soon has enough of that', async () => {
    const { copies, go, whistle, bus, eye } = await near(7, 300);
    go(1);
    whistle('falling');
    expect(go(6, () => copies().length > 0)).toBe(true);
    expect(copies()[0]?.name).toBe('copy_falling');
    go(4);
    bus.emit('player:photographed', { position: [...eye] });
    expect(go(6, () => copies().length > 1)).toBe(true);
    expect(copies()[1]?.name).toBe('copy_shutter');
    for (let i = 0; i < 4; i++) {
      go(6);
      whistle('rising');
    }
    go(8);
    expect(copies()).toHaveLength(3);
  }, 20_000);
});
