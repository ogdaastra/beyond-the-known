import { expect, it } from 'vitest';
import { diving, Mask, Wearing, type MaskCue, type MaskPhase, type Shore } from './mask';
import { DOFF } from './mask-moves';
import { GLASS, maskLens, RIM } from './mask-model';

const FRAME = 1 / 60;
const land: Shore = {
  under: false,
  swims: false,
  depth: 0,
  soon: false,
  aboard: false,
  free: true,
  pressed: false,
  called: false,
  still: false,
};
const sea: Shore = { ...land, under: true, swims: true, depth: 3 };
const surface: Shore = { ...sea, under: false };

function diver() {
  const cues: MaskCue[] = [];
  const mask = new Wearing((cue) => cues.push(cue));
  /** The movements that they went through in that time. */
  const spend = (seconds: number, shore: Shore) => {
    const phases: MaskPhase[] = [];
    for (let i = 0; i < Math.round(seconds / FRAME); i++) {
      mask.update(FRAME, shore);
      if (mask.phase !== phases.at(-1)) phases.push(mask.phase);
    }
    return phases;
  };
  const until = (phase: MaskPhase, time: number, shore: Shore) => {
    for (let i = 0; i < 900 && !(mask.phase === phase && mask.time >= time); i++)
      mask.update(FRAME, shore);
    expect(mask.phase).toBe(phase);
  };
  mask.settle(true);
  return { mask, cues, spend, until };
}

it('is wiped and taken off on land, in that order and with its sounds', () => {
  const { mask, cues, spend } = diver();
  spend(2, sea);
  expect(spend(1, land)).toEqual(['on']);
  expect(spend(9, land)).toEqual(['on', 'wipe', 'on', 'doff', 'off']);
  expect(cues).toEqual(['mask_wipe', 'mask_unlock', 'mask_clips', 'mask_off']);
  expect(mask.shown).toBe(0);
  expect(spend(5, land)).toEqual(['off']);
});

it('stays on for somebody who only comes up for air, or wades', () => {
  const { cues, spend } = diver();
  expect(spend(20, surface)).toEqual(['on']);
  expect(spend(20, { ...land, depth: 0.5 })).toEqual(['on']);
  expect(cues).toEqual([]);
});

it('is not put on by wading in, however far short of swimming', () => {
  const { mask, spend } = diver();
  mask.settle(false);
  expect(spend(5, { ...land, depth: 0.8 })).toEqual(['off']);
});

it('expects a dive only where the fall ends in water to swim in', () => {
  /** A sea level with the world's zero, over flat ground at that height. */
  const shore = (ground: number) => ({
    heightAt: () => ground,
    sampleWater: ([, y]: readonly [number, number, number]) => ({
      submerged: y < 0,
      depth: Math.max(0, -y),
      surfaceY: 0,
      current: null,
      stale: false,
    }),
  });
  // Coming down from a hop, with their eyes 1.9 m above the ground.
  const falls = (ground: number) => diving([0, ground + 1.9, 0], [0, -3, 0], shore(ground));
  expect(falls(0.3)).toBe(false);
  expect(falls(-0.5)).toBe(false);
  expect(diving([0, 1.6, 0], [0, -3, 0], shore(-4))).toBe(true);
  expect(diving([0, 1.6, 0], [0, 3, 0], shore(-4))).toBe(false);
});

it('is not put on for a hop in a dry room that has the sea under its floor', () => {
  // A round room 12 m down, that stands clear of the sea bed.
  const world = {
    heightAt: () => -16,
    sampleWater: ([, y]: readonly [number, number, number]) =>
      y > -12.1 && y < -8.8
        ? { submerged: false, depth: 0, surfaceY: null, current: null, stale: false, around: -y }
        : { submerged: y < 0, depth: Math.max(0, -y), surfaceY: 0, current: null, stale: false },
  };
  for (const up of [2.6, 2.2, 1.7])
    for (const speed of [-1.5, -3, -5.9])
      expect(diving([0, -12 + up, 0], [0, speed, 0], world)).toBe(false);
});

it('waits until both hands have nothing to do', () => {
  const { spend } = diver();
  expect(spend(20, { ...land, free: false })).toEqual(['on']);
  expect(spend(3, land)).toContain('wipe');
});

it('stays on if they go back under before it has come loose, and hooks the hose up again', () => {
  const { mask, cues, spend, until } = diver();
  until('doff', DOFF.click + 0.2, land);
  expect(spend(0.5, sea)).toEqual(['on']);
  expect(mask.shown).toBe(1);
  expect(cues.at(-1)).toBe('mask_lock');
  // All of it is done again the next time, because the glass is wet again.
  expect(spend(9, land)).toEqual(['on', 'wipe', 'on', 'doff', 'off']);
});

it('comes back over the eyes if they go under with it in their hands', () => {
  const { cues, spend, until } = diver();
  until('doff', DOFF.breaks + 0.4, land);
  expect(spend(1.5, sea)).toEqual(['don', 'on']);
  expect(cues.at(-1)).toBe('mask_on');
});

it('is put on before a dive, and by the time that they are under', () => {
  const { mask, spend } = diver();
  mask.settle(false);
  expect(spend(0.45, { ...land, soon: true })).toEqual(['don']);
  expect(spend(0.6, sea)).toEqual(['don', 'on']);
});

it('gives way to work before the hose is off, and hurries after that', () => {
  const { mask, until } = diver();
  until('doff', DOFF.click - 0.2, land);
  mask.update(FRAME, { ...land, pressed: true });
  expect(mask.phase).toBe('on');
  until('doff', DOFF.click + 0.1, land);
  const before = mask.time;
  mask.update(FRAME, { ...land, pressed: true });
  expect(mask.phase).toBe('doff');
  expect(mask.time - before).toBeGreaterThan(1.5 * FRAME);
});

it('only fades where nothing is to move, and is not there at the controls', () => {
  const { mask, cues, spend } = diver();
  expect(spend(6, { ...land, still: true })).toEqual(['on', 'off']);
  expect(cues).toEqual(['mask_unlock']);
  mask.settle(true);
  spend(0.5, { ...sea, aboard: true });
  expect(mask.phase).toBe('off');
  expect(mask.shown).toBe(0);
});

it('never jumps on its way, whichever movement cuts another short', () => {
  const mask = new Mask(() => undefined);
  mask.wearing.settle(true);
  const { mesh } = mask.pane;
  const at = () => {
    mask.root.updateMatrixWorld(true);
    return mesh.matrixWorld.elements.slice(12, 15);
  };
  let before = at();
  let most = 0;
  const spend = (seconds: number, shore: Shore) => {
    for (let i = 0; i < Math.round(seconds / FRAME); i++) {
      mask.update(FRAME, shore, 16 / 9);
      const now = at();
      if (mask.root.visible)
        most = Math.max(most, Math.hypot(...now.map((n, axis) => n - (before[axis] ?? 0))));
      before = now;
    }
  };
  spend(4.4 + DOFF.breaks + 0.5, land);
  expect(mask.phase).toBe('doff');
  spend(2, sea);
  spend(12, land);
  expect(mask.phase).toBe('off');
  expect(most).toBeLessThan(0.045);
  mask.dispose();
});

it('has glass behind all of its soft edge, so that no water on it ends before the view does', () => {
  const lens = maskLens();
  const [at, uv] = [lens.getAttribute('position'), lens.getAttribute('uv')];
  const [wide, high] = GLASS.half;
  // The way that the rim is worked out in its shader, in millimetres out from the window.
  const out = (x: number, y: number) =>
    ((Math.abs(x / wide) ** 4.4 + Math.abs(y / high) ** 4.4) ** (1 / 4.4) - 1) * RIM.size;
  const seen = GLASS.away / 0.0788;
  const index = lens.getIndex();
  if (!index) throw new Error('no faces');
  const uses = new Map<string, [number, number]>();
  for (let i = 0; i < index.count; i += 3)
    for (const [a, b] of [
      [0, 1],
      [1, 2],
      [2, 0],
    ] as const) {
      const pair = [index.getX(i + a), index.getX(i + b)].sort((m, n) => m - n) as [number, number];
      const key = pair.join();
      if (uses.has(key)) uses.delete(key);
      else uses.set(key, pair);
    }
  expect(uses.size).toBeGreaterThan(40);
  for (const [a, b] of uses.values()) {
    const x = ((at.getX(a) + at.getX(b)) / 2) * seen;
    const y = ((at.getY(a) + at.getY(b)) / 2) * seen;
    expect(out(x, y)).toBeGreaterThan(RIM.soft[1] - 0.1);
  }
  // It is a larger piece of the same glass, and not the old one drawn out.
  expect(uv.getX(0) / at.getX(0)).toBeCloseTo(1 / (wide + 0.0016), 3);
  lens.dispose();
});
