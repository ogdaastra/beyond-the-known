import { DoubleSide, Mesh, MeshLambertMaterial } from 'three';
import { entityId, type Vec3 } from '../../contracts';
import { hitfaces, hitshape } from '../../core/hitbox';
import type { CityServices } from '../city/mason';
import { bed, crust } from './works-bones';
import { footing, Form, roll, round, type Piece } from './works-forms';
import { prints, rib } from './works-plan';

const { PI, sin } = Math;

/** One mesh of shared corners, and what takes it away again. All of it is the find, if there is one. */
export function show(
  { render, physics }: CityServices,
  name: string,
  form: Form,
  emissive: number,
  find?: string,
): () => void {
  const geometry = form.geometry();
  const material = new MeshLambertMaterial({ vertexColors: true, emissive, side: DoubleSide });
  const mesh = new Mesh(geometry, material);
  mesh.name = name;
  render.add(mesh, 'world');
  const drop = find && hitshape(physics, find, mesh);
  return () => {
    if (drop) drop();
    render.remove(mesh);
    geometry.dispose();
    material.dispose();
  };
}

/** A rib with a chimney grown round the middle of it. */
function layRib(services: CityServices) {
  const { world, physics } = services;
  const form = new Form();
  const { x, y, z } = rib;
  const find = 'sounding_grown_over_rib';
  const reach = 7.4;
  const along = (t: number): Vec3 => [
    x + t * reach,
    y - 5.4 * Math.abs(t) ** 2.1,
    z + 0.9 * t + 0.5 * t * t,
  ];
  const cuts = 84;
  const arch = Array.from({ length: cuts + 1 }, (_, i): Vec3 => {
    const [px, py, pz] = along((i / cuts) * 2 - 1);
    // Both of its ends are in the ground.
    return [px, i % cuts ? py : footing(world, px, py, pz, 6) - 0.5, pz];
  });
  /** Where it has split across, how far round that goes, and from where. */
  const splits = [
    [0.13, 1.5, 0.4],
    [0.21, 0.9, 3.4],
    [0.3, 1.2, 1.9],
    [0.7, 1.1, 5.1],
    [0.78, 1.7, 2.6],
    [0.89, 1, 0.2],
  ] as const;
  const split = (t: number, turn: number) =>
    splits.reduce((most, [at, wide, from]) => {
      const round_ = Math.abs(((turn - from + 3 * PI) % (2 * PI)) - PI);
      const near = 1 - Math.abs(t - at - 0.008 * sin(turn * 3)) / 0.011;
      return Math.max(most, Math.min(near, 1 - round_ / wide));
    }, 0);
  /** Long furrows that wander a little on the way, deeper where it has lain open for longest. */
  const furrow = (t: number, turn: number) =>
    0.5 + 0.3 * sin(turn * 5 + 1.6 * sin(t * 9)) + 0.2 * sin(turn * 9 - 2.2 * sin(t * 6 + 1));
  form.limb(
    arch,
    (t, turn) =>
      (0.62 - 0.24 * Math.abs(t - 0.4)) *
      (1 + 0.07 * sin(t * 23 + 2 * sin(turn)) - 0.11 * furrow(t, turn) - 0.06 * split(t, turn)),
    0xcfc6ae,
    {
      sides: 20,
      light: (t, turn) => {
        // Stained from the ground up, and again where it goes into the rock.
        const out = Math.abs(t * 2 - 1);
        const foot = Math.max(0, (out - 0.72) / 0.28);
        const socket = Math.max(0, 1 - (out - 0.38) / 0.16);
        const stain = 1 - 0.5 * foot ** 1.4 - 0.42 * Math.min(1, socket);
        return stain * (1.14 - 0.52 * furrow(t, turn)) * (1 - 0.72 * split(t, turn));
      },
    },
  );
  // The chimney has closed round it a skin at a time, and each of them reached a little further.
  for (const side of [-1, 1])
    for (let k = 0; k < 14; k++) {
      const t = side * (0.24 + k * 0.0125 + 0.004 * roll(k, side));
      const wide = 0.62 + 1.25 * (1 - k / 14) ** 1.7 + 0.12 * roll(k, side, 2);
      form.limb(
        [along(t - side * 0.05), along(t), along(t + side * 0.006)],
        (at) => wide * (at < 0.9 ? 1 : 0.9),
        [0x3d2f26, 0x4c3a2d, 0x332822][k % 3] ?? 0x3d2f26,
        { sides: 11, light: () => 0.85 + 0.3 * roll(side, k) },
      );
    }
  const off = show(services, 'sounding-rib', form, 0x14100c, find);
  const solid = [-1, 1].map((side) => {
    const at = arch[Math.round(cuts * (side < 0 ? 1 / 7 : 6 / 7))] ?? [x, y, z];
    return physics.addCollider({
      group: 'static',
      position: at,
      shape: { kind: 'sphere', radius: 0.7 },
      userData: entityId(find),
    });
  });
  return () => {
    for (const each of solid) physics.removeCollider(each);
    off();
  };
}

/** The shore of a lake of brine, where the salt has set round two that lay there. */
function* layPrints(services: CityServices) {
  const form = new Form();
  const { large, small, brine, middle } = prints;
  yield* crust(form, services.world, {
    middle,
    half: [16, 14],
    step: 0.6,
    close: { x: [-421, -408.5], z: [-495.6, -489], step: 0.21 },
    colour: 0xe6e1d8,
    // Their tails were under the brine, and nothing of them is left there.
    brine,
    bodies: [
      { notched: false, lay: [large] },
      {
        notched: true,
        // The small one did not keep still.
        lay: [
          [0, 1],
          [0.05, 0.9],
          [-0.03, 0.8],
        ].map(([turn = 0, size = 1]) => ({
          at: small.at,
          turn: small.turn + turn,
          size: small.size * size,
        })),
      },
    ],
  });
  // Only where they lay. The rest of the salt is salt.
  const beds: ReturnType<typeof bed>[] = [];
  for (const lain of [large, small]) {
    beds.push(bed(services.world, lain, brine - 0.7));
    yield;
  }
  const off = show(services, 'sounding-salt', form, 0x1c1a18);
  const drops = beds.map(({ vertices, indices }) =>
    hitfaces(services.physics, 'sounding_salt_prints', vertices, indices),
  );
  return () => {
    for (const drop of drops) drop();
    off();
  };
}

export const inTheKilns: readonly Piece[] = [
  { at: [rib.x + 9, -654, rib.z], near: round(rib.x, rib.z, 120, -690, -560), lay: layRib },
  {
    at: prints.large.at,
    near: round(prints.large.at[0], prints.large.at[2], 120, -690, -560),
    lay: layPrints,
  },
];
