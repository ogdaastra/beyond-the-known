import { DoubleSide, Mesh, MeshLambertMaterial } from 'three';
import type { Vec3 } from '../../contracts';
import type { CityServices } from '../city/mason';
import { crust } from './works-bones';
import { footing, Form, roll, round, type Piece } from './works-forms';
import { prints, rib } from './works-plan';

const { cos, PI, sin } = Math;

/** One mesh of shared corners, and what takes it away again. */
export function show(
  { render }: Pick<CityServices, 'render'>,
  name: string,
  form: Form,
  emissive: number,
): () => void {
  const geometry = form.geometry();
  const material = new MeshLambertMaterial({ vertexColors: true, emissive, side: DoubleSide });
  const mesh = new Mesh(geometry, material);
  mesh.name = name;
  render.add(mesh, 'world');
  return () => {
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
  const reach = 7.4;
  const along = (t: number): Vec3 => [
    x + t * reach,
    y - 5.4 * Math.abs(t) ** 2.1,
    z + 0.9 * t + 0.5 * t * t,
  ];
  const arch = Array.from({ length: 15 }, (_, i): Vec3 => {
    const [px, py, pz] = along((i / 14) * 2 - 1);
    // Both of its ends are in the ground.
    return [px, i % 14 ? py : footing(world, px, py, pz, 6) - 0.5, pz];
  });
  form.limb(arch, (t) => 0.62 - 0.24 * Math.abs(t - 0.4), 0xcfc6ae, {
    sides: 8,
    light: (t) => 0.8 + 0.25 * sin(t * PI),
  });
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
  const off = show(services, 'sounding-rib', form, 0x14100c);
  const solid = [-1, 1].map((side) => {
    const at = arch[side < 0 ? 2 : 12] ?? [x, y, z];
    return physics.addCollider({
      group: 'static',
      position: at,
      shape: { kind: 'sphere', radius: 0.7 },
    });
  });
  return () => {
    for (const each of solid) physics.removeCollider(each);
    off();
  };
}

/** The shore of a lake of brine, where the salt has set round two that lay there. */
function layPrints(services: CityServices) {
  const { world } = services;
  const form = new Form();
  const { large, small, brine, lake } = prints;
  const salt = 0xe6e1d8;
  crust(form, world, {
    middle: [-411, brine + 1, -593.5],
    half: [14, 14],
    step: 0.3,
    colour: salt,
    // Their tails are under the brine, and nothing of them is left there.
    over: brine - 0.1,
    bodies: [
      { notched: false, lay: [large] },
      {
        notched: true,
        // The small one did not keep still.
        lay: [
          [0, 0, 1],
          [0.3, 0.1, 0.92],
          [-0.32, -0.09, 0.95],
        ].map(([out = 0, turn = 0, size = 1]) => ({
          at: [small.at[0] + out, small.at[1], small.at[2] - out] as const,
          turn: small.turn + turn,
          size: small.size * size,
        })),
      },
    ],
  });
  // Broken plates of it lie all along the edge.
  const [lx, lz, lr] = lake;
  for (let i = 0; i < 60; i++) {
    const a = -1.2 - 2.4 * roll(i, 3);
    const far = lr - 5 + 9 * roll(i, 7);
    const [px, pz] = [lx + far * sin(a), lz + far * cos(a)];
    const level = footing(world, px, brine, pz, 3);
    if (level < brine - 0.4 || level > brine + 1.6) continue;
    const size = 0.35 + 0.9 * roll(i, 11) ** 2;
    const tip = 0.16 * roll(i, 13);
    const edge = Array.from({ length: 6 }, (_, k) => {
      const b = (k * PI) / 3 + 0.5 * roll(i, k);
      const r = size * (0.75 + 0.4 * roll(k, i));
      return form.corner(
        [px + r * cos(b), level + 0.05 + tip * cos(b), pz + r * sin(b)],
        salt,
        0.82 + 0.25 * roll(i, 17),
      );
    });
    for (let k = 2; k < 6; k++) form.triangle(edge[0] ?? 0, edge[k] ?? 0, edge[k - 1] ?? 0);
  }
  return show(services, 'sounding-salt', form, 0x1c1a18);
}

export const inTheKilns: readonly Piece[] = [
  { at: [rib.x + 9, -654, rib.z], near: round(rib.x, rib.z, 120, -690, -560), lay: layRib },
  {
    at: prints.large.at,
    near: round(prints.large.at[0], prints.large.at[2], 120, -690, -560),
    lay: layPrints,
  },
];
