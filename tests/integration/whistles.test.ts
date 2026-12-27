import { expect, it } from 'vitest';
import type { Vec3, Whistle } from '../../src/contracts';
import { creatures, stage } from './sea-stage';

const STEP = 1 / 20;
const grounds = (habit: string) => creatures.find((one) => one.habit === habit)?.grounds ?? [];

/** Beside the first ground of a kind, by day, with everybody already settled there. */
async function beside(habit: string, metres: number, n = 0) {
  const at = grounds(habit)[n]?.at ?? [0, 0, 0];
  const eye: Vec3 = [at[0] + metres, at[1] + 1, at[2]];
  const sea = await stage(eye, 400, 100);
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += STEP) sea.step(STEP);
  };
  const names = (from = 0) => sea.heard.slice(from).map(({ name }) => name.replace(/_on$/, ''));
  const whistle = (call: Whistle, open = true) => {
    const from = sea.heard.length;
    sea.services.bus.emit('player:whistled', { call, position: eye, open, under: true });
    return from;
  };
  run(3);
  return { sea, eye, run, names, whistle };
}

it('is answered from the place of whoever answers', async () => {
  const { sea, run, whistle } = await beside('asks_for_touch', 22);
  const from = whistle('rising');
  run(4);
  const [answer] = sea.heard.slice(from).filter(({ name }) => /^burble_(call|shy)/.test(name));
  expect(answer).toBeDefined();
  const [one] = sea.open.burbles
    .map(({ rover }) => rover.position)
    .sort(
      (a, b) =>
        Math.hypot(a[0] - (answer?.at[0] ?? 0), a[2] - (answer?.at[2] ?? 0)) -
        Math.hypot(b[0] - (answer?.at[0] ?? 0), b[2] - (answer?.at[2] ?? 0)),
    );
  expect(Math.hypot((one?.[0] ?? 0) - (answer?.at[0] ?? 0))).toBeLessThan(12);
  // In its own voice, and not in that of any of them.
  const who = sea.open.burbles.findIndex(({ rover }) => rover.position === one);
  expect(answer?.voice).toEqual({ who });
});

it('goes out over the whole sea, and somebody very large has heard it', async () => {
  const [at] = grounds('asks_for_touch');
  const sea = await stage(at?.at ?? [0, -10, 0], 400, 60);
  for (let i = 0; i < 20; i++) sea.step(STEP);
  const [walker] = sea.giants.hoopbacks;
  if (!walker) throw new Error('Nobody walks there');
  const [x, y, z] = walker.whereabouts;
  sea.camera.position.set(x + 240, y, z);
  for (let i = 0; i < 20; i++) sea.step(STEP);
  const from = sea.heard.length;
  const call = { call: 'rising', open: true, under: true } as const;
  sea.services.bus.emit('player:whistled', { ...call, position: [x + 240, y, z] });
  for (let i = 0; i < 90; i++) sea.step(STEP);
  const big = /^(giant_far|giant_near|hoop_call|over_call)/;
  expect(sea.heard.slice(from).some(({ name }) => big.test(name))).toBe(true);
});

it('stays inside with whoever whistles in there', async () => {
  const { run, names, whistle } = await beside('asks_for_touch', 22);
  const from = whistle('rising', false);
  run(6);
  expect(names(from).filter((name) => /call|shy|answer/.test(name))).toEqual([]);
});
