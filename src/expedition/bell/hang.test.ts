import { expect, it } from 'vitest';
import { BALL, Hang, STRANDS, SWAY, type Room } from './hang';

const dt = 1 / 60;
const still = [0, 0] as const;
const hung = (room?: Room) => new Hang([0, 1, 0], 880, room);
/** Seconds until `test` says so, or `most`. */
function wait(hang: Hang, test: () => boolean, most = 400): number {
  let seconds = 0;
  for (; seconds < most && !test(); seconds += dt) hang.step(dt, still);
  return seconds;
}

it('starts and stops gently, and comes to a stand at both ends of its cable by itself', () => {
  const hang = hung();
  hang.lever = 1;
  for (let i = 0; i < 60; i++) hang.step(dt, still);
  expect(hang.speed).toBeGreaterThan(0.1);
  expect(hang.speed).toBeLessThan(1.4);
  const down = wait(hang, () => hang.arrived === 'end');
  expect(hang.out).toBeCloseTo(880);
  expect(hang.at[1]).toBeCloseTo(-879);
  // Long enough to feel how far it is, and not so long that nobody wants to do it again.
  expect(down).toBeGreaterThan(100);
  expect(down).toBeLessThan(190);
  expect(hang.lever).toBe(0);
  hang.step(dt, still);
  expect(hang.arrived).toBeNull();
  hang.lever = -1;
  wait(hang, () => hang.arrived === 'top');
  expect(hang.out).toBe(0);
  expect(hang.speed).toBe(0);
});

it('stays where it is when the lever is let go of', () => {
  const hang = hung();
  hang.lever = 1;
  wait(hang, () => hang.out > 200);
  hang.lever = 0;
  wait(hang, () => hang.speed === 0, 20);
  const { out } = hang;
  expect(out).toBeLessThan(220);
  for (let i = 0; i < 300; i++) hang.step(dt, still);
  expect(hang.out).toBe(out);
});

it('lies on rock under it, and says so once', () => {
  const hang = hung(([, y], [, way], metres) => (way < 0 ? Math.min(metres, y + 100) : metres));
  hang.lever = 1;
  let times = 0;
  for (let i = 0; i < 60 * 60; i++) {
    hang.step(dt, still);
    times += Number(hang.arrived === 'bed');
  }
  expect(times).toBe(1);
  expect(hang.at[1]).toBeGreaterThan(-100 + BALL - 0.1);
  expect(hang.at[1]).toBeLessThan(-100 + BALL + 0.5);
});

it('swings to whoever throws their weight about, never far, and bounces off a wall', () => {
  const hang = hung();
  hang.out = 300;
  let most = 0;
  for (let i = 0; i < 60 * 60; i++) {
    hang.step(dt, [hang.at[0] > 0 ? 1 : -1, 0]);
    most = Math.max(most, Math.abs(hang.at[0]));
  }
  expect(most).toBeGreaterThan(2);
  expect(most).toBeLessThan(SWAY + 0.6);

  const beside = hung(([x], [way], metres) => (way > 0 ? Math.min(metres, 3 - x) : metres));
  beside.out = 300;
  let hits = 0;
  for (let i = 0; i < 60 * 40; i++) {
    beside.step(dt, [1, 0]);
    hits = Math.max(hits, beside.bump);
    expect(beside.at[0] + BALL).toBeLessThan(3.05);
  }
  expect(hits).toBeGreaterThan(0);
});

it('hardly moves in the well of the float', () => {
  const hang = hung();
  for (let i = 0; i < 600; i++) hang.step(dt, [1, 1]);
  expect(Math.hypot(hang.at[0], hang.at[2])).toBeLessThan(0.05);
});

it('goes where it is taken, past the end of its cable, and can be hauled up from there', () => {
  const hang = hung();
  hang.out = 400;
  hang.hold = { to: [3, -950, 1], pace: 10 };
  const seconds = wait(hang, () => hang.at[1] < -949);
  expect(seconds).toBeLessThan(75);
  for (let i = 0; i < 300; i++) hang.step(dt, still);
  const [, deep] = hang.at;
  expect(Math.abs(deep + 950)).toBeLessThan(1);
  expect(hang.at[0]).toBeCloseTo(3, 0);
  hang.hold = null;
  // No more cable comes off the drum, but it stays out until somebody asks for it.
  hang.lever = 1;
  for (let i = 0; i < 120; i++) hang.step(dt, still);
  expect(hang.at[1]).toBeCloseTo(deep, 0);
  hang.lever = -1;
  expect(wait(hang, () => hang.arrived === 'top')).toBeLessThan(170);
});

it('wears the cable through only while both pull, a strand at a time', () => {
  const hang = hung();
  hang.out = 400;
  hang.hold = { to: [0, -950, 0], pace: 10 };
  for (let i = 0; i < 60 * 10; i++) hang.step(dt, still);
  expect(hang.strands).toBe(STRANDS);
  const { pull } = hang;
  hang.lever = -1;
  let snaps = 0;
  const seconds = wait(hang, () => {
    snaps += Number(hang.snapped);
    return hang.loose;
  });
  expect(hang.pull).toBeGreaterThan(pull);
  // Time enough to see it on the dial and think better of it.
  expect(seconds).toBeGreaterThan(15);
  expect(snaps).toBe(STRANDS);
});

it('sinks without its cable, floats up without its lead, and is carried by what has it', () => {
  const hang = hung();
  hang.out = 500;
  hang.strands = 0;
  for (let i = 0; i < 600; i++) hang.step(dt, still);
  expect(hang.out).toBeGreaterThan(510);
  hang.hold = { to: [0, -950, 0], pace: 10 };
  expect(wait(hang, () => hang.at[1] < -948)).toBeLessThan(60);
  for (let i = 0; i < 600; i++) hang.step(dt, still);
  expect(Math.abs(hang.at[1] + 950)).toBeLessThan(1.5);
  hang.hold = null;
  hang.light = true;
  expect(wait(hang, () => hang.arrived === 'top')).toBeLessThan(150);
  hang.step(dt, still);
  expect(hang.arrived).toBeNull();
  hang.reset();
  expect(hang.loose).toBe(false);
  expect(hang.light).toBe(false);
  expect(hang.out).toBe(0);
});
