import { Euler, Matrix4, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CLAM, type Striker, type Vec3 } from '../contracts';
import { blank, pose } from './pose';
import { drawnTo, lensed, Snared } from './snared';

const strikers: readonly Striker[] = [
  ...(['scanner', 'pick', 'cutter', 'probe', 'tongs', 'builder', 'fists', 'hauler'] as const),
];
const base = pose([-0.25, -0.3, -0.35], [0, 0.4, -0.9], [0.6, -0.6, -0.4], [0.3, 0.3, 0.3, 0.3]);

/** A clam of that size on that slope, and somebody who has a hand in it. */
function scene(size: number, slope: number, fov: number) {
  const clam = new Matrix4().compose(
    new Vector3(3, -12, 5),
    new Quaternion().setFromEuler(new Euler(slope, 1.2, slope / 2, 'YXZ')),
    new Vector3(size, size, size),
  );
  const { eye, yaw, pitch } = drawnTo(clam, size, CLAM.bitten(size));
  const camera = new PerspectiveCamera(fov);
  camera.position.fromArray(eye);
  camera.rotation.set(pitch, yaw, 0, 'YXZ');
  return { clam, camera, view: lensed(camera, new Matrix4()) };
}
const place = (at: Vec3, clam: Matrix4, view: Matrix4) =>
  new Vector3().fromArray(at).applyMatrix4(clam).applyMatrix4(view);

describe.each(strikers)('a hand in a clam, and a %s in the other', (what) => {
  const { left, right, blows, opens, long, draws, tugs } = new Snared(what).ordeal;

  it('goes from one thing to the next, and ends where it began', () => {
    for (const keys of [left, right]) {
      const times = keys.map(({ time }) => time);
      expect(times).toEqual([...times].sort((a, b) => a - b));
      expect(new Set(times).size).toBe(times.length);
      expect(keys[0]?.pose).toBeNull();
      expect(keys.at(-1)?.pose).toBeNull();
      expect(times.at(-1)).toBe(long);
    }
    expect(blows.length).toBeGreaterThan(1);
    for (const { time } of blows) {
      // Nothing lands before it is in the hand, and nothing after the clam has given way.
      expect(time).toBeLessThanOrEqual(opens);
      expect(right.some((key) => key.time === time && key.hit)).toBe(true);
    }
    const first = blows.find(({ with: how }) => how !== 'fist');
    expect(first?.time).toBeGreaterThan((draws ?? 0) + 0.4);
    for (const tug of tugs) expect(tug).toBeLessThan(blows[0]?.time ?? 0);
  });

  it.each([
    [0.87, 0, 70],
    [1.25, 0.35, 70],
    [1.1, -0.3, 50],
    [1, 0.2, 100],
  ])('fits a clam of size %s on a slope of %s, seen at %s degrees', (size, slope, fov) => {
    const { clam, camera, view } = scene(size, slope, fov);
    const snared = new Snared(what);
    const mouth = new Vector3();
    const [hand, other] = [blank(), blank()];
    const [now, struck] = [new Vector3(), new Vector3()];
    for (let time = 0.08; time < opens; time += 0.02) {
      snared.time = time;
      const open = snared.open(size, 1);
      snared.fit(camera, clam, open);
      expect(snared.read(0, base, hand)).toBeCloseTo(1, 3);
      mouth.copy(place(CLAM.mouth(open), clam, view));
      now.fromArray(hand);
      // The palm stays right behind the lips, however they pull.
      expect(now.distanceTo(mouth)).toBeLessThan(0.1);
      // Nobody can hide a hand of theirs that is stuck: it is well inside the picture.
      expect(Math.abs(now.x / now.z)).toBeLessThan(0.4);
      expect(Math.abs(now.y / now.z)).toBeLessThan(0.45);
    }
    for (const { time, with: how } of blows) {
      if (how !== 'tool') continue;
      snared.time = time;
      const open = snared.open(size, 1);
      snared.fit(camera, clam, open);
      snared.read(1, base, other);
      struck.set(-(other[0] ?? 0), other[1] ?? 0, other[2] ?? 0);
      // The hand is as far from the shell as what it holds is long.
      const lid = place(CLAM.lid(open), clam, view);
      expect(struck.distanceTo(lid)).toBeGreaterThan(0.12);
      expect(struck.distanceTo(lid)).toBeLessThan(0.5);
    }
    snared.time = long;
    expect(snared.over).toBe(true);
    expect(snared.read(0, base, hand)).toBe(0);
    for (const [i, value] of base.entries()) expect(hand[i]).toBeCloseTo(value, 5);
  });
});
