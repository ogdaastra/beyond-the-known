import {
  Color,
  CylinderGeometry,
  DoubleSide,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
} from 'three';
import type { Vec3 } from '../../contracts';
import { hitshape } from '../../core/hitbox';
import { hoop } from '../city/hoop';
import { carved, Mason, tone, type CityServices } from '../city/mason';
import { put } from '../city/stands';
import { limb, turned as carve } from '../city/turned';
import { footing, Form, mix, rope, roll, round, standing, turned, type Piece } from './works-forms';
import { boom, HOOK, hung, lengths, order, seat, stand, well } from './works-plan';

const { exp, min, PI, sin } = Math;
const metal = () => carved(0x141a1e);

const SKIN = 'sounding_shed_skin';

/** The arm that the second line goes out over the hole by. */
function layBoom(services: CityServices) {
  const { world } = services;
  const m = new Mason();
  const [x, y, z] = boom.at;
  const at: Vec3 = [x, footing(world, x, y, z), z];
  const { tip } = boom;
  const back = mix(at, tip, -0.42);
  const heel: Vec3 = [back[0], footing(world, back[0], at[1], back[2]) - 0.3, back[2]];
  m.mark(SKIN);
  m.within([x, z], () => {
    // Two legs in one bent piece, standing in a stone each.
    limb(
      m,
      [
        [0.15, -0.4, -1.05],
        [-0.02, 0.2, -1],
        [-0.42, 1.1, -0.72],
        [-0.85, 1.75, -0.36],
        [-1.05, 2, 0],
        [-0.85, 1.75, 0.36],
        [-0.42, 1.1, 0.72],
        [-0.02, 0.2, 1],
        [0.15, -0.4, 1.05],
      ].map(([u = 0, h = 0, v = 0]): Vec3 => [at[0] + u, at[1] + h, at[2] + v]),
      (t) => {
        const foot = Math.abs(2 * t - 1);
        return [0.13 + 0.06 * foot ** 3, 0.12 + 0.05 * (1 - foot)];
      },
      [1, 0.4, 0],
      () => tone.alloy,
    );
    for (const side of [-1, 1])
      carve(
        m,
        (u, h, v) => [at[0] + 0.1 + u, at[1] + h, at[2] + side * 1.02 + v],
        [
          { wide: 0.52, deep: 0.42, up: -0.5 },
          { wide: 0.46, deep: 0.37, up: 0.12 },
          { wide: 0.34, deep: 0.26, up: 0.3, tilt: [0.06, 0] },
        ],
        [tone.deep, tone.slate],
        { square: 3 },
      );
    // The arm is one long forging, thick over the legs and thin at its end, and bowed like a rod.
    const start: Vec3 = [heel[0], heel[1] + 0.62, heel[2]];
    const rest: Vec3 = [at[0] - 1.05, at[1] + 2.14, at[2]];
    const bow = (a: Vec3, b: Vec3, t: number, by: number): Vec3 => {
      const [px, py, pz] = mix(a, b, t);
      return [px, py + by * sin(PI * t), pz];
    };
    limb(
      m,
      [
        ...[0, 0.25, 0.5, 0.75].map((t) => bow(start, rest, t, -0.12)),
        ...[0, 0.12, 0.25, 0.4, 0.55, 0.7, 0.85, 1].map((t) => bow(rest, tip, t, 0.22)),
      ],
      (t) => {
        const near = 1 - min(1, Math.abs(t - 0.32) / 0.68);
        return [0.09 + 0.06 * near, 0.09 + 0.15 * near];
      },
      [0, 1, 0],
      () => tone.alloy,
    );
    // A stone holds its other end down.
    carve(
      m,
      (u, h, v) => [heel[0] + u, heel[1] + h, heel[2] + v],
      [
        { wide: 0.78, deep: 0.62, up: -0.3 },
        { wide: 0.72, deep: 0.6, up: 0.35 },
        { wide: 0.6, deep: 0.5, up: 0.78, tilt: [0.1, 0] },
        { wide: 0.36, deep: 0.3, up: 0.98, tilt: [0.1, 0] },
      ],
      [tone.deep, tone.slate],
      { square: 3 },
    );
  });
  // A wheel at the end that the line ran over.
  const wheel = (a: number, r: number, out: number): Vec3 => [
    tip[0] + r * Math.cos(a),
    tip[1] - 0.1 + r * sin(a),
    tip[2] + out,
  ];
  for (const side of [-0.1, 0.1])
    hoop(m, (a, out, by) => wheel(a, 0.38 + out, side + by), {
      ...{ parts: 20, thick: 0.05, wide: 0.035, bevel: 0.3 },
      colour: () => tone.bright,
    });
  hoop(m, (a, out, by) => wheel(a, 0.31 + out, by), {
    ...{ parts: 20, thick: 0.03, wide: 0.09, bevel: 0 },
    colour: () => tone.alloy,
  });
  for (let i = 0; i < 5; i++) {
    const a = (i * 2 * PI) / 5;
    limb(
      m,
      [0, 0.5, 1].map((t) => wheel(a + 0.6 * t * t, 0.05 + 0.25 * t, 0)),
      () => [0.04, 0.035],
      [0, 0, 1],
      () => tone.alloy,
    );
  }
  turned(
    m,
    [tip[0], tip[1] - 0.1, tip[2] - 0.2],
    [0, 0, 1],
    [
      [0, 0.07],
      [0.04, 0.09],
      [0.36, 0.09],
      [0.4, 0.07],
    ],
    tone.bright,
    { sides: 12 },
  );
  return m.build('sounding-boom', services, metal());
}

/** The second line, from the arm down to the floor under the hole. */
function layDrop(services: CityServices) {
  const m = new Mason();
  const { at, tip } = boom;
  const down: Vec3 = [tip[0] - 0.36, tip[1] - 0.2, tip[2]];
  m.within([well.x, well.z], () => {
    rope(m, [
      [at[0] - 0.6, at[1] + 0.5, at[2]],
      [at[0] - 1.1, at[1] + 2.4, at[2]],
      [tip[0], tip[1] + 0.32, tip[2]],
      down,
      ...Array.from({ length: 8 }, (_, i): Vec3 => [
        down[0] - 0.25 * sin(i * 1.3),
        tip[1] - 6 - i * 26,
        down[2] + 0.3 * sin(i * 2.1),
      ]),
    ]);
  });
  return m.build('sounding-drop', services, metal());
}

/** A sheet of cast skin, in the shape of the fin that it came off. */
function laySkin({ render, physics }: CityServices) {
  const form = new Form();
  const [across, along] = [16, 40];
  const long = 9.5;
  const rows: number[][] = [];
  for (let j = 0; j <= along; j++) {
    const t = j / along;
    // Narrow where it joined the body, wide below that, and drawn out to a tip.
    const wide = 3.5 * sin(PI * min(1, 0.1 + t * 0.9) ** 0.75) ** 0.8 + 0.04;
    const lean = 2.6 * t * t;
    // Something once took a piece out of the back edge.
    const bite = 1.05 * exp(-(((t - 0.66) / 0.045) ** 2));
    rows.push(
      Array.from({ length: across + 1 }, (_, i) => {
        const u = i / across;
        const reach = (u - 0.5) * wide + lean;
        const edge = u > 0.5 ? bite * (2 * u - 1) ** 2 : 0;
        const fold = 0.42 * sin(u * 5.2 + t * 7.5) + 0.2 * sin(u * 11 - t * 13);
        // Long scales, set like tiles.
        const scale = (i + (j % 2) * 0.5) % 2 < 1 ? 1.08 : 0.86;
        return form.corner(
          [reach - edge, -t * long, fold * (0.35 + 0.65 * t)],
          0xd9d3be,
          scale * (0.94 + 0.12 * roll(i, j)),
        );
      }),
    );
  }
  for (let j = 0; j < along; j++)
    for (let i = 0; i < across; i++)
      form.quad(
        rows[j]?.[i] ?? 0,
        rows[j]?.[i + 1] ?? 0,
        rows[j + 1]?.[i + 1] ?? 0,
        rows[j + 1]?.[i] ?? 0,
      );
  const geometry = form.geometry();
  const material = new MeshLambertMaterial({
    vertexColors: true,
    flatShading: true,
    side: DoubleSide,
    emissive: 0x25231c,
    transparent: true,
    opacity: 0.86,
  });
  const skin = new Mesh(geometry, material);
  skin.name = 'sounding-skin';
  const { at, tip } = boom;
  const hook = mix([at[0], at[1] + 2, at[2]], tip, 0.62);
  skin.position.fromArray(hook);
  skin.rotation.y = 0.35;
  render.add(skin, 'world');
  // It sways by half a metre at its tip and less above, so its shape stays where it hangs.
  const drop = hitshape(physics, SKIN, skin);
  return {
    sway(seconds: number, still: boolean) {
      const t = still ? 0 : seconds;
      skin.rotation.x = 0.05 * sin(t * 0.52);
      skin.rotation.z = 0.035 * sin(t * 0.37 + 1);
    },
    off() {
      drop();
      render.remove(skin);
      geometry.dispose();
      material.dispose();
    },
  };
}

/** The frame on the shelf, without its bars, and the seat by the edge. */
function layStand(services: CityServices) {
  const { world } = services;
  const m = new Mason();
  const { turn } = stand;
  const [x, y, z] = stand.at;
  const at: Vec3 = [x, footing(world, x, y, z), z];
  m.within([x, z], () => {
    for (const side of [-1, 1]) {
      const [fx, , fz] = put(at, turn, side * 1.95, 0, 0);
      const low = footing(world, fx, at[1], fz, 2.5) - at[1];
      // Two broad blades of stone lean in to each other, as the towers of their city do.
      carve(
        m,
        (u, h, v) => put(at, turn, side * u, h, v),
        [
          { wide: 0.42, deep: 0.5, up: low - 0.4, aside: 2.02 },
          { wide: 0.34, deep: 0.42, up: low + 0.18, aside: 2.02 },
          { wide: 0.22, deep: 0.27, up: 0.9, aside: 2.0 },
          { wide: 0.18, deep: 0.23, up: 1.75, aside: 1.9 },
          { wide: 0.17, deep: 0.23, up: HOOK + 0.35, aside: 1.74 },
          { wide: 0.18, deep: 0.27, up: HOOK + 0.78, aside: 1.62, tilt: [-0.09, 0] },
        ],
        [0x33404f, tone.slate, tone.slate, tone.slate, tone.pale],
        { square: 3 },
      );
    }
    // The bar over them is level below, and rises towards one end like a wing.
    m.chain(
      Array.from({ length: 15 }, (_, i) => {
        const t = i / 14;
        const u = -2.12 + 4.24 * t;
        const end = Math.abs(2 * t - 1) ** 6;
        const low = HOOK + 0.3 + 0.1 * end;
        const tall = 0.2 + 0.2 * sin(PI * min(1, 0.16 + 0.78 * t ** 1.3)) - 0.12 * end;
        const deep = 0.13 - 0.05 * end;
        return (
          [
            [-deep, 0.15],
            [-deep, 0.75],
            [-0.6 * deep, 1],
            [0.6 * deep, 1],
            [deep, 0.75],
            [deep, 0.15],
            [0.7 * deep, 0],
            [-0.7 * deep, 0],
          ] as const
        ).map(([v, h]) => put(at, turn, u, low + tall * h, v));
      }),
      () => tone.alloy,
    );
    order.forEach((note, place) => {
      const u = hung(place);
      // As many studs over each bar as there are times its note goes into the lowest.
      for (let k = 0; k < note; k++)
        for (const face of [-1, 1])
          m.block(
            put(at, turn, u + (k - (note - 1) / 2) * 0.12, HOOK + 0.44, face * 0.14),
            [0.035, 0.05, 0.03],
            tone.bright,
            { turn, bevel: 0.01, loose: true },
          );
      for (const side of [-0.05, 0.05])
        m.rod(
          put(at, turn, u + side, HOOK + 0.32, 0),
          put(at, turn, u + side * 0.6, HOOK - 0.06, 0),
          0.012,
          tone.bone,
          { sides: 4 },
        );
    });
    // Something to strike them with, put back on its peg.
    m.rod(put(at, turn, 1.95, 1.5, 0.28), put(at, turn, 1.99, 0.78, 0.3), 0.03, tone.pale);
    carve(
      m,
      (u, h, v) => put(at, turn, 1.995 + u, 0.7 + h, 0.3 + v),
      [
        { wide: 0.04, deep: 0.04, up: -0.12 },
        { wide: 0.085, deep: 0.085, up: -0.05 },
        { wide: 0.09, deep: 0.09, up: 0.03 },
        { wide: 0.05, deep: 0.05, up: 0.11 },
      ],
      [tone.bone],
      { square: 2, sides: 12 },
    );
  });

  const [bx, by, bz] = seat.at;
  const bench: Vec3 = [bx, footing(world, bx, by, bz), bz];
  m.mark('sounding_watch_seat');
  m.within([x, z], () => {
    // One stone, dished for one, with an end that rises beside whoever sits there.
    carve(
      m,
      (u, h, v) => put(bench, seat.turn, u, h, v - 0.1),
      [
        { wide: 0.6, deep: 0.36, up: -0.2 },
        { wide: 0.5, deep: 0.27, up: 0.14 },
        { wide: 0.54, deep: 0.3, up: 0.3 },
        { wide: 0.72, deep: 0.37, up: 0.44, tilt: [0.05, 0] },
        { wide: 0.72, deep: 0.37, up: 0.52, tilt: [0.07, 0] },
        { wide: 0.63, deep: 0.29, up: 0.55, tilt: [0.05, 0] },
        { wide: 0.4, deep: 0.18, up: 0.5 },
      ],
      [tone.slate, tone.slate, tone.slate, tone.pale, tone.pale, tone.pale],
      { square: 4, sides: 20 },
    );
    standing(m, bench, seat.turn, 0.02, 0.66);
  });
  return m.build('sounding-stand', services, metal());
}

/** The four bars. They swing a little when they are struck, and shine while they sound. */
export function hangBars({ render, world }: CityServices) {
  const { turn } = stand;
  const [x, y, z] = stand.at;
  const at: Vec3 = [x, footing(world, x, y, z), z];
  // Many hands have worn them thin in the middle.
  const bar = new CylinderGeometry(0.085, 0.085, 1, 16, 14).translate(0, -0.5, 0);
  const points = bar.getAttribute('position');
  for (let i = 0; i < points.count; i++) {
    const thin = 1 - 0.42 * exp(-(((points.getY(i) + 0.56) / 0.14) ** 2));
    points.setXYZ(i, points.getX(i) * thin, points.getY(i), points.getZ(i) * thin);
  }
  bar.computeVertexNormals();
  const material = new MeshLambertMaterial({ color: 0xffffff, emissive: 0x2a1c10 });
  const mesh = new InstancedMesh(bar, material, order.length);
  mesh.name = 'sounding-bars';
  mesh.frustumCulled = false;
  render.add(mesh, 'world');
  const [matrix, spin, lean, tint] = [
    new Matrix4(),
    new Quaternion(),
    new Quaternion(),
    new Color(),
  ];
  const [up, side] = [new Vector3(0, 1, 0), new Vector3(1, 0, 0)];
  const [spot, size] = [new Vector3(), new Vector3()];
  const base = new Color(tone.bright);
  /** How long ago each was struck, and how hard. */
  const rung = order.map(() => ({ ago: Infinity, hard: 0 }));
  const place = (i: number, still: boolean) => {
    const { ago, hard } = rung[i] ?? { ago: Infinity, hard: 0 };
    const left = ago < 9 ? hard * exp(-ago * 0.62) : 0;
    const swing = still || !left ? 0 : 0.2 * left * sin(ago * 5.4);
    spin.setFromAxisAngle(up, turn);
    lean.setFromAxisAngle(side, swing);
    spot.fromArray(put(at, turn, hung(i), HOOK - 0.06, 0));
    size.set(1, lengths[(order[i] ?? 1) - 1] ?? 1, 1);
    mesh.setMatrixAt(i, matrix.compose(spot, spin.multiply(lean), size));
    const light = 0.75 + 2.6 * left;
    mesh.setColorAt(i, tint.setRGB(base.r * light, base.g * light, base.b * light * (1 + left)));
    return left > 0.004;
  };
  let moving = true;
  return {
    mesh,
    /** Sounds the one whose note is so many times the lowest. */
    ring(note: number, hard: number) {
      const i = order.findIndex((each) => each === note);
      const one = rung[i];
      if (!one) return;
      one.ago = 0;
      one.hard = hard;
      moving = true;
    },
    update(dt: number, still: boolean) {
      if (!moving) return;
      moving = false;
      for (const [i, one] of rung.entries()) {
        one.ago += dt;
        if (place(i, still)) moving = true;
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    off() {
      render.remove(mesh);
      mesh.dispose();
      bar.dispose();
      material.dispose();
    },
  };
}
export type Bars = ReturnType<typeof hangBars>;

/** What moves here says so through these. */
export interface Moving {
  skin: ReturnType<typeof laySkin> | null;
  bars: Bars | null;
}
export const inTheWood = (moving: Moving): readonly Piece[] => [
  { at: boom.at, near: round(boom.at[0], boom.at[2], 120, -620, -440), lay: layBoom },
  {
    at: boom.at,
    near: round(boom.at[0], boom.at[2], 120, -620, -440),
    lay: (services) => {
      const skin = (moving.skin = laySkin(services));
      return () => {
        moving.skin = null;
        skin.off();
      };
    },
  },
  // It is in sight all the way down.
  { at: boom.at, near: round(well.x, well.z, 90, -760, -470), lay: layDrop },
  {
    at: stand.at,
    near: round(stand.at[0], stand.at[2], 110, -580, -430),
    lay: (services) => {
      const off = layStand(services);
      const bars = (moving.bars = hangBars(services));
      return () => {
        moving.bars = null;
        bars.off();
        off();
      };
    },
  },
];
