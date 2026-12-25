import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Regard } from './regard';

/** As much of a sheet of light as the view asks about. */
class Leaf {
  constructor(private readonly wall: boolean) {}
  hasAttribute = (name: string) => name === 'data-wall' && this.wall;
  closest = () => this;
}

beforeEach(() => {
  vi.stubGlobal('innerWidth', 1000);
  vi.stubGlobal('innerHeight', 500);
  vi.stubGlobal('Element', Leaf);
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

function set(share = 1) {
  const heard = new Map<string, (event: unknown) => void>();
  let open: Leaf | null = null;
  const root = {
    addEventListener: (kind: string, listener: (event: unknown) => void) =>
      heard.set(kind, listener),
    querySelector: () => open,
  };
  const regard = new Regard(root as never, () => share);
  regard.init();
  return {
    regard,
    show: (sheet: Leaf | null) => {
      open = sheet;
    },
    point: (clientX: number, clientY: number) =>
      heard.get('pointermove')?.({ target: open, clientX, clientY }),
    pass: (seconds: number) => {
      for (let i = 0; i < seconds * 60; i++) regard.update(1 / 60);
    },
  };
}

it('leans towards the pointer over the wrist, comes to rest, and goes back', () => {
  const { regard, show, point, pass } = set();
  show(new Leaf(false));
  pass(0.1);
  point(1000, 0);
  pass(4);
  const [yaw, pitch] = regard.glance();
  // To the right and up.
  expect(yaw).toBeLessThan(0);
  expect(pitch).toBeGreaterThan(0);
  expect(regard.onWall()).toEqual([0, 0]);
  const there = [...regard.at];
  pass(0.1);
  expect(regard.at).toEqual(there);
  show(null);
  pass(4);
  expect(regard.at.map(Math.abs)).toEqual([0, 0]);
});

it('goes as far as was asked for, and moves nothing but the eye at a machine', () => {
  const half = set(0.5);
  half.show(new Leaf(true));
  half.pass(0.1);
  half.point(1000, 250);
  half.pass(4);
  expect(half.regard.onWall()[0]).toBeCloseTo(0.5);
  expect(half.regard.glance()).toEqual([0, 0]);
  const none = set(0);
  none.show(new Leaf(true));
  none.pass(0.1);
  none.point(1000, 250);
  none.pass(4);
  expect(none.regard.onWall()).toEqual([0, 0]);
});
