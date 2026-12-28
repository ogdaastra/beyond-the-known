import {
  BoxGeometry,
  Frustum,
  Matrix4,
  MeshBasicMaterial,
  PerspectiveCamera,
  Vector3,
  type InterleavedBufferAttribute,
} from 'three';
import { expect, it } from 'vitest';
import { Around, bearing, wedgeOf } from './around';
import { dice } from './growth';

const roll = dice(5);
/** Things all the way round, from beside somebody's feet to far off. */
const spots = Array.from({ length: 900 }, () => {
  const [angle, far] = [roll() * Math.PI * 2, 4 + 80 * roll()];
  return new Vector3(Math.sin(angle) * far, 0, Math.cos(angle) * far);
});
const rows = new Float32Array(spots.length * 16);
spots.forEach((at, i) => new Matrix4().setPosition(at).toArray(rows, i * 16));

function mount() {
  const around = new Around(new BoxGeometry(), new MeshBasicMaterial(), 4);
  around.begin();
  spots.forEach(({ x, z }, i) => {
    around.take(rows, null, i, 1, bearing(x, z), Math.asin(1 / Math.hypot(x, z)));
  });
  around.settle();
  return around;
}
const drawn = (around: Around) => {
  const matrix = new Matrix4();
  return Array.from({ length: around.count }, (_, i) => {
    const { elements } = around.getMatrixAt(i, matrix);
    return `${elements[12].toFixed(3)},${elements[14].toFixed(3)}`;
  });
};
const key = ({ x, z }: Vector3) => `${Math.fround(x).toFixed(3)},${Math.fround(z).toFixed(3)}`;

it('draws everything in view once, whichever way somebody looks', () => {
  const around = mount();
  const camera = new PerspectiveCamera(70, 1.6, 0.1, 500);
  const wedge = { middle: 0, half: 0 };
  const frustum = new Frustum();
  let most = 0;
  for (let turn = -4; turn < 4; turn += 0.13)
    for (const pitch of [-1.5, -0.7, 0, 0.4, 1.2]) {
      camera.rotation.set(pitch, turn, 0.02, 'YXZ');
      camera.updateMatrixWorld();
      around.aim(wedgeOf(camera, wedge));
      const list = drawn(around);
      const unique = new Set(list);
      expect(unique.size).toBe(list.length);
      frustum.setFromProjectionMatrix(
        new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      );
      // At any height, because hills are.
      for (const spot of spots)
        for (const y of [-20, -1.6, 15])
          if (frustum.containsPoint(new Vector3(spot.x, y, spot.z)))
            expect(unique.has(key(spot))).toBe(true);
      if (pitch === 0) most = Math.max(most, list.length);
    }
  // And little that is not.
  expect(most).toBeLessThan(spots.length * 0.52);
});

it('sends nothing to the graphics card when somebody only turns', () => {
  const around = mount();
  const list = () => (around.instanceMatrix as unknown as InterleavedBufferAttribute).data;
  const [before, { version }] = [list(), list()];
  for (let middle = 0; middle < 7; middle += 0.4) around.aim({ middle, half: 0.8 });
  expect(list()).toBe(before);
  expect(list().version).toBe(version);
});

it('draws nothing where there is nothing', () => {
  const around = new Around(new BoxGeometry(), new MeshBasicMaterial(), 1);
  around.begin();
  around.settle();
  around.aim({ middle: 1, half: Math.PI });
  expect(around.visible).toBe(false);
  around.begin();
  around.take(rows, null, 0, 1, 0, 0.1);
  around.settle();
  around.aim({ middle: Math.PI, half: 0.8 });
  expect(around.count).toBe(0);
});

it('leaves out from either end only what is lost, and puts it back', () => {
  const around = new Around(new BoxGeometry(), new MeshBasicMaterial(), 4);
  const high = ({ x }: Vector3) => (x > 0 ? 20 : -20);
  around.begin(0, 0);
  spots.forEach((at, i) => {
    const far = Math.hypot(at.x, at.z);
    if (far < 9) return;
    const wide = Math.asin(1 / far);
    around.take(rows, null, i, 1, bearing(at.x, at.z), wide, [high(at) - 1, high(at) + 1, far - 1]);
  });
  around.settle();
  for (let middle = 0; middle < 7; middle += 0.5) {
    around.aim({ middle, half: 0.9 });
    const before = drawn(around);
    const back = around.trim(0, 3, (foot, _head, near) => foot > 0 && near > 2);
    const kept = new Set(drawn(around));
    const gone = before.filter((one) => !kept.has(one));
    // Three metres to the side, some of it may be nearer than it was.
    for (const spot of spots)
      if (gone.includes(key(spot))) {
        expect(spot.x).toBeGreaterThan(0);
        expect(Math.hypot(spot.x, spot.z)).toBeGreaterThan(6);
      }
    if (Math.abs(middle - 1.5) < 0.1) expect(gone.length).toBeGreaterThan(before.length / 2);
    back?.();
    expect(drawn(around)).toEqual(before);
  }
});
