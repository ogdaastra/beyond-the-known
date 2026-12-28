import { BoxGeometry, Matrix4, PlaneGeometry, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { fittings } from './habitat-fittings';
import { HANGING } from './photo-card';
import { WallShape, type Panel } from './wall-shape';

const CARD = [0.4, 0.3] as const;
const eye = new Vector3(0, 1.6, 0);
const ahead = new Vector3(0, 0, -1);
const at = (x: number, y: number, z: number) => new Matrix4().makeTranslation(x, y, z);

/** A wall two metres ahead that is three metres wide, and whatever else there is. */
function room(...more: Panel[]) {
  const wall = { geometry: new PlaneGeometry(3, 3), matrix: at(0, 1.5, -2) };
  const shape = new WallShape();
  shape.gather([wall, ...more], eye, 3);
  const fit = (way = ahead, far = 3) => shape.fit(eye, way.clone().normalize(), far, CARD);
  return { shape, fit };
}

it('puts a card flat on the wall that is looked at', () => {
  const place = room().fit();
  expect(place?.out.z).toBeCloseTo(1);
  expect(place?.at.x).toBeCloseTo(0);
  expect(place?.at.y).toBeCloseTo(1.6);
  // Just in front of it.
  expect(place?.at.z).toBeGreaterThan(-2);
  expect(place?.at.z).toBeLessThan(-1.98);
});

it('does not reach a far wall, or hang a card over the end of one', () => {
  const { fit } = room();
  expect(fit(ahead, 1.9)).toBeNull();
  expect(fit(new Vector3(1.2, 0, -2))).not.toBeNull();
  expect(fit(new Vector3(1.4, 0, -2))).toBeNull();
});

it('lies on small unevenness, and not over a rib', () => {
  const batten = (deep: number) => ({
    geometry: new BoxGeometry(0.05, 3, deep * 2),
    matrix: at(0, 1.5, -2),
  });
  const flat = room().fit()?.at.z ?? 0;
  expect(room(batten(0.012)).fit()?.at.z).toBeCloseTo(flat + 0.012);
  expect(room(batten(0.06)).fit()).toBeNull();
});

it('takes neither floors nor what is seen from behind', () => {
  const floor = { geometry: new PlaneGeometry(6, 6).rotateX(-Math.PI / 2), matrix: at(0, 0, 0) };
  expect(room(floor).fit(new Vector3(0, -1, -0.4))).toBeNull();
  const back = {
    geometry: new PlaneGeometry(3, 3).rotateY(Math.PI),
    matrix: at(0, 1.5, -1),
  };
  expect(room(back).fit()?.at.z).toBeCloseTo(room().fit()?.at.z ?? 0);
});

it('notices when the wall behind a card is gone', () => {
  const { shape, fit } = room();
  const place = fit();
  if (!place) throw new Error('No place');
  expect(shape.holds(place)).toBe(true);
  shape.gather([{ geometry: new PlaneGeometry(3, 3), matrix: at(0, 1.5, -2.6) }], place.at, 1);
  expect(shape.holds(place)).toBe(false);
  shape.gather([], place.at, 1);
  expect(shape.holds(place)).toBe(false);
});

/** The front of the lockers, from the middle of a room. */
function lockers() {
  const { cabin } = fittings.locker?.() ?? {};
  if (!cabin) throw new Error('No lockers');
  const shape = new WallShape();
  const from = new Vector3(1.6, 1.62, 0);
  shape.gather([{ geometry: cabin, matrix: new Matrix4() }], from, 4);
  return (y: number, z: number, aside = 0.42) =>
    shape.fit(
      from,
      new Vector3(0.215, y, z).sub(from).normalize(),
      2.9,
      [HANGING.wide, HANGING.high],
      aside,
      new Vector3(1, 0, 0),
    );
}

it('hangs a card on the door of a locker', () => {
  const place = lockers()(1.66, 0, 0);
  expect(place?.out.x).toBeCloseTo(1);
  expect(place?.at.x).toBeGreaterThan(0.215);
  expect(place?.at.x).toBeLessThan(0.24);
});

it('goes beside the handles of a locker, and never through one', () => {
  const fit = lockers();
  for (const [y, z] of [
    [1.24, 0.15],
    [1.3, 0],
    [0.6, 0],
    [0.6, 0.5],
  ] as const) {
    const at = fit(y, z)?.at;
    expect(at, `${String(y)}, ${String(z)}`).toBeDefined();
    if (!at) continue;
    for (const door of [-0.52, 0, 0.52]) {
      const clear = (high: number, side: number) =>
        Math.abs(at.y - high) > HANGING.high / 2 || Math.abs(at.z - side) > HANGING.wide / 2;
      expect(clear(1.24, door + 0.15)).toBe(true);
      expect(clear(0.6, door)).toBe(true);
    }
  }
});
