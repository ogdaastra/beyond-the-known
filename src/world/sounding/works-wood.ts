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
import { Mason, stone, tone, type CityServices } from '../city/mason';
import { put } from '../city/stands';
import { footing, Form, mix, rope, roll, round, turned, type Piece } from './works-forms';
import { boom, HOOK, hung, lengths, order, seat, stand, well } from './works-plan';

const { exp, min, PI, sin } = Math;
const metal = () => stone(0x141a1e);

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
    m.block([at[0], at[1] + 0.05, at[2]], [0.8, 0.35, 0.95], tone.deep);
    for (const side of [-0.7, 0.7])
      m.beam(
        [at[0], at[1] - 0.2, at[2] + side],
        [at[0] - 1.2, at[1] + 2.5, at[2]],
        0.2,
        0.22,
        tone.alloy,
      );
    m.beam(heel, mix(at, [tip[0], tip[1], tip[2]], 0.13), 0.24, 0.3, tone.alloy);
    m.beam([at[0] - 0.7, at[1] + 1.7, at[2]], tip, 0.2, 0.3, tone.alloy);
    m.block(heel, [0.7, 0.4, 0.7], tone.deep);
  });
  // A wheel at the end that the line ran over.
  turned(
    m,
    [tip[0], tip[1] - 0.1, tip[2] - 0.12],
    [0, 0, 1],
    [
      [0, 0.42],
      [0.06, 0.34],
      [0.18, 0.34],
      [0.24, 0.42],
    ],
    tone.bright,
    { sides: 14 },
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
      const foot: Vec3 = [fx, footing(world, fx, at[1], fz, 2.5), fz];
      m.block([foot[0], foot[1] - 0.05, foot[2]], [0.42, 0.34, 0.62], tone.deep, { turn });
      m.beam(
        [foot[0], foot[1] - 0.1, foot[2]],
        put(at, turn, side * 1.72, HOOK + 0.5, 0),
        0.24,
        0.3,
        tone.slate,
      );
    }
    m.beam(
      put(at, turn, -2.15, HOOK + 0.42, 0),
      put(at, turn, 2.15, HOOK + 0.42, 0),
      0.26,
      0.24,
      tone.alloy,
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
    m.block(put(at, turn, 1.995, 0.7, 0.3), [0.09, 0.09, 0.09], tone.bone, { turn, bevel: 0.03 });
  });

  const [bx, by, bz] = seat.at;
  const bench: Vec3 = [bx, footing(world, bx, by, bz), bz];
  m.mark('sounding_watch_seat');
  m.within([x, z], () => {
    m.block(put(bench, seat.turn, 0, 0.2, -0.1), [0.62, 0.24, 0.28], tone.slate, {
      turn: seat.turn,
    });
    m.block(put(bench, seat.turn, 0, 0.48, -0.1), [0.7, 0.06, 0.34], tone.pale, {
      turn: seat.turn,
    });
    m.block(put(bench, seat.turn, 0, 0.0, 0.62), [0.66, 0.1, 0.4], 0x4a5568, { turn: seat.turn });
    // Two hollows, a foot's length each.
    for (const u of [-0.21, 0.21])
      m.block(put(bench, seat.turn, u, 0.106, 0.6), [0.1, 0.008, 0.23], tone.basalt, {
        turn: seat.turn,
        bevel: 0,
        loose: true,
      });
  });
  return m.build('sounding-stand', services, metal());
}

/** The four bars. They swing a little when they are struck, and shine while they sound. */
export function hangBars({ render, world }: CityServices) {
  const { turn } = stand;
  const [x, y, z] = stand.at;
  const at: Vec3 = [x, footing(world, x, y, z), z];
  // Many hands have worn them thin in the middle.
  const bar = new CylinderGeometry(0.085, 0.085, 1, 8, 8).translate(0, -0.5, 0);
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
