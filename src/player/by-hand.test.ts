import { Group, MeshBasicMaterial, Object3D, Vector3 } from 'three';
import { expect, it, vi } from 'vitest';
import { itemId, type Used } from '../contracts';
import { Body } from './body';
import { ByHand, type Chances } from './by-hand';
import { Hands, type Scene } from './hands';
import { Marks } from './marks';

const FRAME = 1 / 60;
const [water, biscuit, dressing] = [
  itemId('itm_clean_water'),
  itemId('itm_field_ration'),
  itemId('itm_field_dressing'),
];

function mount() {
  const material = new MeshBasicMaterial();
  const hands = new Hands(material, material);
  const [left] = hands.arms;
  const marks = new Marks(left, material);
  const shown: Used[] = [];
  const root = new Group();
  const things = {
    sample: new Group(),
    get: () => ({ root, show: (used: Used) => void shown.push(used) }),
  };
  const sound = vi.fn<(cue: string) => void>();
  const byHand = new ByHand(hands, things, marks, sound);
  const scene: Scene = {
    ...{ dt: FRAME, real: FRAME, now: 0, still: false, mode: 'walking', spread: 1, pitch: 0 },
    ...{ body: new Body().motion, using: false, ready: false, tool: new Object3D(), kept: false },
    ...{ drive: null, work: 0.28, style: 'steady', gliding: false, bracing: false, wall: 1 },
    ...{ ledge: null, thing: null, controls: null, look: 0, level: 0 },
  };
  const chances: Chances = {
    ...{ dt: FRAME, still: false, free: true, reads: false, steers: false, masked: false },
    up: new Vector3(0, 1, 0),
  };
  let now = 0;
  const run = (seconds: number, some: Partial<Chances> = {}) => {
    for (const until = now + seconds; now < until; now += FRAME) {
      hands.update({ ...scene, now });
      byHand.update({ ...chances, ...some });
    }
  };
  return { hands, marks, byHand, shown, sound, root, run };
}

it('takes the good of it at the first mouthful, once, and drinks up', () => {
  const { byHand, run, shown, sound, root, hands } = mount();
  const land = vi.fn();
  byHand.use(water, land);
  run(0.6);
  expect(land).not.toHaveBeenCalled();
  expect(root.parent).toBeTruthy();
  run(0.7);
  expect(land).toHaveBeenCalledOnce();
  run(3);
  expect(land).toHaveBeenCalledOnce();
  expect(shown.at(-1)?.left).toBeLessThan(0.3);
  expect(sound.mock.calls.flat()).toContain('hand_uncork');
  expect(byHand.busy).toBe(false);
  expect(hands.job).toBeNull();
  expect(byHand.tilt).toBeLessThan(0.001);
});

it('does good all the same when something comes between', () => {
  const { byHand, run, hands } = mount();
  const land = vi.fn();
  byHand.use(biscuit, land);
  run(0.4);
  hands.play('flinch', true);
  byHand.settle();
  expect(land).toHaveBeenCalledOnce();
  run(3);
  expect(land).toHaveBeenCalledOnce();
  expect(byHand.busy).toBe(false);
});

it('goes faster with one after the other, and never loses one', () => {
  const { byHand, run } = mount();
  const lands = [vi.fn(), vi.fn(), vi.fn()];
  const [first, second, third] = lands;
  byHand.use(biscuit, first ?? vi.fn());
  run(0.2);
  byHand.use(biscuit, second ?? vi.fn());
  expect(first).toHaveBeenCalledOnce();
  run(1.2);
  byHand.use(biscuit, third ?? vi.fn());
  expect(second).toHaveBeenCalledOnce();
  // At more than one and a half times the speed, counted from the pocket.
  run(0.9);
  expect(third).toHaveBeenCalledOnce();
  run(3);
  for (const land of lands) expect(land).toHaveBeenCalledOnce();
});

it('never keeps anybody waiting who has no hand free, or no breath left', () => {
  const { byHand, run } = mount();
  const land = vi.fn();
  byHand.use(water, land);
  run(1, { free: false });
  expect(land).not.toHaveBeenCalled();
  run(0.4, { free: false });
  expect(land).toHaveBeenCalledOnce();

  const breath = vi.fn();
  byHand.use(itemId('itm_air_flask'), breath, { now: true });
  expect(breath).toHaveBeenCalledOnce();
  run(3);
  expect(breath).toHaveBeenCalledOnce();
});

it('does it at once where nothing is to move, and leaves the bandage on', () => {
  const { byHand, run, marks, sound, root } = mount();
  const land = vi.fn();
  byHand.use(dressing, land);
  run(FRAME, { still: true });
  expect(land).toHaveBeenCalledOnce();
  expect(sound).toHaveBeenCalledOnce();
  expect(root.parent).toBeNull();
  expect(marks.has('bandage')).toBe(true);
  marks.update(600);
  expect(marks.has('bandage')).toBe(false);
});

it('takes nothing once another save is loaded', () => {
  const { byHand, run } = mount();
  const land = vi.fn();
  byHand.use(dressing, land);
  run(0.3);
  byHand.forget();
  run(3);
  expect(land).not.toHaveBeenCalled();
});

it('has both hands to itself for a bandage, and for nothing that one hand can do', () => {
  const { byHand, run } = mount();
  byHand.use(dressing, vi.fn());
  expect(byHand.both).toBe(true);
  run(1);
  expect(byHand.both).toBe(true);
  run(3.5);
  expect(byHand.both).toBe(false);
  byHand.use(biscuit, vi.fn());
  run(0.5);
  expect(byHand.both).toBe(false);
});
