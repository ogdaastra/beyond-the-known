import { Matrix4, MeshLambertMaterial, PerspectiveCamera, Vector3 } from 'three';
import { expect, it } from 'vitest';
import type { GameServices, Vec3 } from '../contracts';
import { kinds } from './kinds';
import { bandsOf, meet, PlantScan } from './plant-scan';
import type { Stand } from './scenery';

const kindOf = (name: string) => {
  const kind = kinds.find((one) => one.name === name);
  if (!kind) throw new Error(name);
  return kind;
};

/** Some of a kind, a metre and a half tall, each at a place of its own. */
function stand(name: string, places: readonly Vec3[], count = places.length): Stand {
  const kind = kindOf(name);
  const rows = new Float32Array(places.length * 16);
  places.forEach((at, i) => {
    new Matrix4()
      .makeScale(1.5, 1.5, 1.5)
      .setPosition(...at)
      .toArray(rows, i * 16);
  });
  const form = kind.form(false);
  form.computeBoundingSphere();
  const { center, radius } = form.boundingSphere ?? { center: new Vector3(), radius: 1 };
  const material = new MeshLambertMaterial();
  return { kind, rows, count, span: center.length() + radius, form, material };
}

function setup(stands: Stand[]) {
  const camera = new PerspectiveCamera();
  const recorded = new Set<string>();
  let held = false;
  const sites = new Map<string, Vec3>();
  const scan = new PlantScan(
    { about: () => stands, ways: () => [] },
    {
      watch: (id, _page, { position }) => {
        sites.set(id, position);
        return () => sites.delete(id);
      },
    },
  );
  scan.init({
    clock: { paused: false },
    render: { camera },
    content: { discovery: (id: string) => ({ id }) },
    discovery: { isRecorded: (id: string) => recorded.has(id) },
    input: { isDown: () => held },
  } as unknown as GameServices);
  return {
    scan,
    camera,
    recorded,
    sites,
    hold: (down: boolean) => (held = down),
    /** The kinds that the scanner can be used on now. */
    offered: () => [...sites].filter(([, [x]]) => Number.isFinite(x)).map(([id]) => id),
    look: (x: number, y: number, z: number, seconds = 0.3) => {
      camera.lookAt(x, y, z);
      camera.updateMatrixWorld();
      for (let t = 0; t < seconds; t += 0.05) scan.update(0.05);
    },
  };
}

it('offers the plant that is looked at, and nothing between them', () => {
  const { offered, look, sites, scan } = setup([
    stand('urchin', [[0, -0.5, -4]]),
    stand('puff', [[4, -0.5, -4]]),
  ]);
  look(0, 0, -4);
  expect(offered()).toEqual(['growing_plant_urchin']);
  const [x, y, z] = sites.get('growing_plant_urchin') ?? [0, 0, 0];
  expect(Math.hypot(x, y, z)).toBeGreaterThan(2);
  expect(Math.hypot(x, y, z)).toBeLessThan(5);
  expect(scan.form('growing_plant_urchin')?.sways).toBeTruthy();
  look(4, 0.4, -4);
  expect(offered()).toEqual(['growing_plant_puff']);
  look(2, 6, -4);
  expect(offered()).toEqual([]);
});

it('looks past a kind that is known, to the one behind it', () => {
  const { offered, look, recorded } = setup([
    stand('urchin', [[0, -0.5, -3]]),
    stand('labyrinth', [[0, -0.7, -7]]),
  ]);
  look(0, 0, -4);
  expect(offered()).toEqual(['growing_plant_urchin']);
  recorded.add('plant_urchin');
  look(0, 0, -4);
  expect(offered()).toEqual(['growing_plant_labyrinth']);
});

it('leaves out what is too far off, and what is not drawn on this machine', () => {
  const { offered, look } = setup([
    stand('urchin', [[0, -0.5, -13]]),
    stand(
      'labyrinth',
      [
        [30, 0, 30],
        [0, -0.7, -4],
      ],
      1,
    ),
  ]);
  look(0, 0, -4);
  expect(offered()).toEqual([]);
});

it('takes no notice of a plant that the look only sweeps over, unless the scanner is up', () => {
  const { offered, look, hold } = setup([stand('urchin', [[0, -0.5, -4]])]);
  look(0, 0, -4, 0.05);
  expect(offered()).toEqual([]);
  hold(true);
  look(0, 0, -4, 0.05);
  expect(offered()).toEqual(['growing_plant_urchin']);
});

it('covers a whole form, and leaves the air beside a trunk open', () => {
  const form = kindOf('parasol').form(false);
  const bands = bandsOf(form);
  const at = form.getAttribute('position');
  const spot = new Vector3();
  for (let i = 0; i < at.count; i++) {
    spot.fromBufferAttribute(at, i);
    let inside = false;
    for (let b = 0; b < bands.length; b += 6)
      inside ||= [0, 1, 2].every(
        (k) =>
          spot.getComponent(k) >= (bands[b + k] ?? 0) - 1e-5 &&
          spot.getComponent(k) <= (bands[b + k + 3] ?? 0) + 1e-5,
      );
    expect(inside).toBe(true);
  }
  const still = new Matrix4();
  const ahead = new Vector3(0, 0, -1);
  expect(meet(bands, still, new Vector3(0, 0.1, 5), ahead, 0)).not.toBeNull();
  const wide = form.boundingBox?.max.x ?? 0;
  expect(meet(bands, still, new Vector3(wide * 0.8, 0.2, 5), ahead, 0)).toBeNull();
});
