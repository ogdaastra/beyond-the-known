import { Matrix4, MeshBasicMaterial, Object3D, Vector3 } from 'three';
import { expect, it, vi } from 'vitest';
import { audioCueId, type Shower, type Vec3 } from '../../src/contracts';
import { recorded } from '../../src/audio/recorded';
import { solidsOf } from '../../src/expedition/habitat-solids';
import { hasShower, showerHangs, showerHead, showerPlace } from '../../src/expedition/shower';
import { Body } from '../../src/player/body';
import { Hands, type Scene } from '../../src/player/hands';
import { Rinse } from '../../src/player/rinse';
import { rinsing } from '../../src/player/rinse-moves';
import { LIMBS, type Limb } from '../../src/player/suit-marks';
import { SuitWear } from '../../src/player/suit-wear';

const FRAME = 1 / 60;

/** Somebody in an airlock with a suit that is silty all over, in front of the shower. */
function bather({ still = false } = {}) {
  const material = new MeshBasicMaterial();
  const hands = new Hands(material, material);
  const wears = new SuitWear(() => ({ sun: 0, rain: 0, indoors: true }));
  wears.don(null);
  const { marks } = wears;
  for (const limb of LIMBS)
    marks.sheets[limb].smear({ turn: 0.5, along: limb.endsWith('arm') ? 0.1 : -0.5 }, 0.7, 0.9);
  marks.stain(0x8f8064, 1);
  const sound = vi.fn<(cue: string) => void>();
  const rinse = new Rinse(hands, wears, showerHead(), material, sound);
  const lock = { dry: true };
  const at: Shower = { ...showerHangs, works: () => lock.dry };
  // They look at the wall that it is on, at +Z.
  const eye = new Vector3(at.hook[0], 1.6, 0.25);
  const seen = new Matrix4().makeRotationY(Math.PI).setPosition(eye).invert();
  const scene: Scene = {
    ...{ dt: FRAME, real: FRAME, now: 0, still, mode: 'walking', spread: 1, pitch: 0 },
    ...{ body: new Body().motion, using: false, ready: false, tool: new Object3D(), kept: false },
    ...{ drive: null, work: null, style: 'steady', gliding: false, bracing: false, wall: 1 },
    ...{ ledge: null, thing: null, controls: null, look: 0, level: 0 },
  };
  let now = 0;
  const run = (seconds: number) => {
    for (const until = now + seconds; now < until; now += FRAME) {
      rinse.update({
        ...{ dt: FRAME, still, free: true, eye, up: new Vector3(0, 1, 0), light: undefined },
        toView: (point, out) => out.copy(point).applyMatrix4(seen),
      });
      hands.update({ ...scene, now });
      for (const { root } of hands.arms) root.updateMatrixWorld(true);
    }
  };
  const silt = (limb: Limb) => marks.sheets[limb].share('silt');
  run(0.5);
  return { rinse, at, run, silt, sound, lock, eye, marks };
}

it('has a recording of every sound of the shower', () => {
  const { cues, long, has, runs } = rinsing(showerHead());
  expect(cues.map(([, cue]) => cue).filter((cue) => !recorded.has(audioCueId(cue)))).toEqual([]);
  const times = cues.map(([time]) => time);
  expect(times).toEqual([...times].sort((a, b) => a - b));
  // It is in a hand for as long as water comes out of it, and back on its hook at the end.
  expect(runs[0]).toBeGreaterThan(has[0]);
  expect(runs[1]).toBeLessThan(has[2]);
  expect(has[2]).toBeLessThan(long);
});

it('takes the silt off one arm, then the other, and then the rest of them', () => {
  const { rinse, at, run, silt, sound } = bather();
  const before = silt('left-arm');
  expect(before).toBeGreaterThan(0.2);
  expect(rinse.take(at, false, true)).toBe(true);
  expect(rinse.take(at, false, true)).toBe(false);
  expect(rinse.off).toBeNull();
  run(0.9);
  expect(rinse.off).toBe(at);
  expect(silt('left-arm')).toBeCloseTo(before);
  run(3);
  expect(silt('left-arm')).toBeLessThan(0.15);
  expect(silt('right-arm')).toBeCloseTo(before);
  run(5);
  for (const limb of LIMBS) expect(silt(limb)).toBeLessThan(0.05);
  expect(rinse.busy).toBe(false);
  expect(sound.mock.calls.at(-1)).toEqual(['rinse_take']);
});

it('leaves the rest as it is when they walk off with it, or the sea comes in', () => {
  for (const leave of ['walk', 'flood'] as const) {
    const { rinse, at, run, silt, sound, lock, eye } = bather();
    rinse.take(at, false, true);
    run(3.9);
    const left = silt('right-arm');
    if (leave === 'walk') eye.z -= 2.5;
    else lock.dry = false;
    run(1);
    expect(rinse.off).toBeNull();
    expect(rinse.busy).toBe(false);
    expect(sound).toHaveBeenCalledWith('rinse_off');
    expect(silt('right-arm')).toBeCloseTo(left);
    expect(left).toBeGreaterThan(0.2);
  }
});

it('needs free hands, and no movement of somebody who wants none', () => {
  const busy = bather();
  expect(busy.rinse.take(busy.at, false, false)).toBe(false);
  const { rinse, at, run, silt } = bather({ still: true });
  expect(rinse.take(at, true, false)).toBe(true);
  run(0.3);
  expect(rinse.off).toBeNull();
  run(1);
  for (const limb of LIMBS) expect(silt(limb)).toBeLessThan(0.05);
  expect(rinse.busy).toBe(false);
});

it('hangs where they can aim at it, in every room that has one', () => {
  for (const shape of ['airlock', 'pod', 'bell']) {
    const [solid, ...more] = solidsOf(shape).filter(({ shower }) => shower);
    expect(more).toEqual([]);
    const place = showerPlace(shape, new Matrix4());
    for (const point of [showerHangs.hook, showerHangs.outlet]) {
      const [x, y, z] = new Vector3(...point).applyMatrix4(place).toArray() as Vec3;
      expect(Math.abs(x - (solid?.at[0] ?? 9))).toBeLessThan(solid?.half[0] ?? 0);
      expect(Math.abs(y - (solid?.at[1] ?? 9))).toBeLessThan(solid?.half[1] ?? 0);
      expect(Math.abs(z)).toBeLessThan(1);
      expect(Math.sign(z)).toBe(Math.sign(solid?.at[2] ?? 0));
    }
  }
  expect(hasShower('room')).toBe(false);
});
