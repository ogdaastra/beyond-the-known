import { type BufferGeometry, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { depositModel } from './deposit-models';
import { emberVent, ventHeat } from './ember-vent';
import { openingShape, standing } from './opening';

const [OPEN, SHUT] = [9, 4];

describe('things that open and shut', () => {
  it.each(['night_cup', 'rain_funnel', 'gape_clam'])(
    'keeps every pose of a %s in one shape, and moves no point far between two of them',
    (model) => {
      const { geometry, opens } = depositModel(model);
      if (!opens) throw new Error('It does not open');
      const shape = geometry();
      const names = ['position', 'pose1', 'pose2', 'pose3', 'pose4'];
      const poses = names.map((name) => shape.getAttribute(name));
      const [from, to] = [new Vector3(), new Vector3()];
      for (const [k, pose] of poses.entries()) {
        const straight = opens(k / 4).getAttribute('position');
        expect(pose.count).toBe(straight.count);
        const last = poses[Math.max(0, k - 1)] ?? pose;
        for (let i = 0; i < pose.count; i++) {
          to.fromBufferAttribute(pose, i);
          expect(to.distanceTo(from.fromBufferAttribute(straight, i))).toBeLessThan(1e-6);
          expect(to.distanceTo(from.fromBufferAttribute(last, i))).toBeLessThan(0.4);
        }
      }
    },
  );

  it('hands out the shape of one that is half way', () => {
    const { geometry, opens } = depositModel('gape_clam');
    const shape = geometry();
    const same = standing(shape, 0.2);
    for (const open of [0, 0.5, 1]) {
      const stood = standing(shape, open, same).getAttribute('position');
      const straight = opens?.(open).getAttribute('position');
      for (let i = 0; i < stood.count; i += 7)
        expect(stood.getY(i)).toBeCloseTo(straight?.getY(i) ?? NaN, 5);
    }
  });

  it('says so when a pose is made of other points', () => {
    const { opens } = depositModel('gape_clam');
    const other = (open: number): BufferGeometry => (open < 1 && opens ? opens(open) : emberVent());
    expect(() => openingShape(other)).toThrow(/other points/);
  });
});

describe('an ember vent', () => {
  it('heats up and cools down without a jump, from one round into the next as well', () => {
    const round = OPEN + SHUT;
    const step = 1 / 120;
    for (let at = 0; at < round; at += step) {
      const [now, next] = [at, (at + step) % round].map((t) => ventHeat(t, OPEN, SHUT));
      expect(Math.abs((now ?? 0) - (next ?? 0)), String(at)).toBeLessThan(0.04);
    }
  });

  it('is at its hottest while it burns, and gives notice before', () => {
    for (let at = OPEN + 0.25; at < OPEN + SHUT; at += 0.1)
      expect(ventHeat(at, OPEN, SHUT)).toBeGreaterThan(0.6);
    expect(ventHeat(6, OPEN, SHUT)).toBe(0);
    expect(ventHeat(OPEN - 0.2, OPEN, SHUT)).toBeGreaterThan(0.25);
  });

  it('is a fine shape without a broken point in it', () => {
    const shape = emberVent();
    for (const name of ['position', 'normal', 'color', 'own', 'root'])
      expect(shape.getAttribute(name).array.every(Number.isFinite), name).toBe(true);
    const faces = (shape.index?.count ?? 0) / 3;
    expect(faces).toBeGreaterThan(8000);
    expect(faces).toBeLessThan(16000);
  });
});
