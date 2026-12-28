import { expect, it } from 'vitest';
import { suitLook } from '../../src/contracts';
import { Lids } from '../../src/expedition/own-face';
import { armOf, figureShape } from '../../src/player/figure/shape';

/** The lids over that many seconds. */
const watch = (fear: number, seconds = 60) => {
  let at = 0;
  const lids = new Lids(() => (at = (at + 0.37) % 1));
  return Array.from({ length: seconds * 60 }, () => {
    lids.update(1 / 60, fear);
    return lids.shut.value;
  });
};
const blinks = (shut: readonly number[]) =>
  shut.filter((now, i) => now > 0.5 && (shut[i - 1] ?? 0) <= 0.5).length;

it('blinks now and then, all the way, and is open in between', () => {
  const shut = watch(0);
  expect(blinks(shut)).toBeGreaterThan(8);
  expect(blinks(shut)).toBeLessThan(30);
  expect(Math.max(...shut)).toBeGreaterThan(0.95);
  expect(shut.filter((now) => now === 0).length / shut.length).toBeGreaterThan(0.9);
});

it('stares with wide eyes when afraid, and blinks less', () => {
  const shut = watch(1);
  expect(Math.min(...shut)).toBeLessThan(-0.2);
  expect(blinks(shut)).toBeLessThan(blinks(watch(0)));
});

it('leaves room for a bare head above the collar', () => {
  const figure = figureShape(suitLook(null), null, true);
  const [place, joint] = [figure.getAttribute('position'), figure.getAttribute('skinIndex')];
  // The arms are drawn elsewhere, and only come to the shoulders on their joints.
  const trunk = Array.from({ length: place.count }, (_, i) => i).filter(
    (i) => joint.getX(i) < armOf(0),
  );
  expect(Math.max(...trunk.map((i) => place.getY(i)))).toBeLessThan(-0.12);
  figure.dispose();
});
