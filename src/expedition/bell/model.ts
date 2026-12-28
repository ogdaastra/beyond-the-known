import {
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Euler,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  Quaternion,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
  type BufferGeometry,
  type MeshStandardMaterial,
} from 'three';
import type { Handles, Vec3 } from '../../contracts';
import { Forge } from '../forge';
import { Glass } from './glass';
import { needle } from './hang';
import { gleams, ironwork } from './paint';
import {
  DECK,
  DIALS,
  DRUM,
  ENDS,
  EYE,
  GLASS,
  HANDLE,
  HUNG,
  LEVER,
  MAST,
  RAIL,
  SHEAVE,
  SOLES,
  STEP,
  TIPS,
  TOLL,
} from './places';

const { cos, sin, PI, max, min } = Math;

const CREAM = 0xd8cdb1;
const ORANGE = 0xc4602c;
const STEEL = 0x7d8a90;
const DARK = 0x2a3236;
const RUST = 0x6e4027;
const LEAD = 0x4a5054;
const BRASS = 0xa6813f;
const WEED = 0x27382c;
const PLANK = 0x8b7c63;
/** Radium. It has been in the dark for a long time, and is still at it. */
const GREEN = new Color(0.2, 1, 0.42);

const Y = new Vector3(0, 1, 0);
const EYES = new Vector3().fromArray(EYE);
/** A round bar from one point to another. */
function rod(forge: Forge, tint: number, from: Vec3, to: Vec3, radius: number, sides = 8): void {
  const a = new Vector3(...from);
  const way = new Vector3(...to).sub(a);
  const long = way.length();
  const { x, y, z } = new Euler().setFromQuaternion(
    new Quaternion().setFromUnitVectors(Y, way.clone().divideScalar(long)),
  );
  forge.tube(tint, radius, radius, long, sides, {
    at: a.addScaledVector(way, 0.5).toArray(),
    turn: [x, y, z],
  });
}
const FLAT: Vec3 = [PI / 2, 0, 0];

/** The float: four legs that go deep enough not to care about the waves, a deck, and the frame. */
function floats(): BufferGeometry {
  const f = new Forge();
  const { top, half, pool } = DECK;
  const leg = half - 0.65;
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      f.tube(CREAM, 0.42, 0.42, 1.5, 14, { at: [x * leg, top - 0.75, z * leg], grain: 0.05 });
      f.tube(WEED, 0.44, 0.52, 8.4, 14, { at: [x * leg, -4, z * leg], tip: 0x5d5a43, grain: 0.2 });
      f.hoop(RUST, 0.45, 0.05, 14, { at: [x * leg, 0.62, z * leg], turn: FLAT });
      rod(f, RUST, [x * leg, -7.4, z * leg], [x * leg * 0.1, 0.9, z * leg], 0.07);
      // The frame leans in over the pool from its corners.
      rod(
        f,
        ORANGE,
        [x * (pool + 0.7), top, z * (pool + 0.35)],
        [x * 0.32, SHEAVE[1], 0],
        0.13,
        10,
      );
      f.tube(DARK, 0.24, 0.28, 0.14, 10, { at: [x * (pool + 0.7), top + 0.07, z * (pool + 0.35)] });
    }
  for (const side of [-1, 1]) {
    f.tube(WEED, 0.62, 0.62, 2 * leg, 12, { at: [side * leg, -7.6, 0], turn: FLAT });
    f.tube(WEED, 0.5, 0.5, 2 * leg, 12, { at: [0, -7.6, side * leg], turn: [0, 0, PI / 2] });
    rod(f, STEEL, [side * 1.62, 4.7, -1.12], [side * 1.62, 4.7, 1.12], 0.06);
    // Beams under the deck.
    f.box(DARK, [2 * half, 0.24, 0.16], { at: [0, top - 0.22, side * leg] });
    f.box(DARK, [0.16, 0.24, 2 * half], { at: [side * leg, top - 0.22, 0] });
    f.box(DARK, [0.14, 0.3, 2 * pool + 0.3], { at: [side * (pool + 0.05), top - 0.17, 0] });
    f.box(DARK, [2 * pool + 0.3, 0.3, 0.14], { at: [0, top - 0.17, side * (pool + 0.05)] });
  }
  // Planks, each with an edge of its own, and the pool in the middle of them.
  const wide = 0.27;
  for (let x = -half + wide / 2; x < half; x += wide) {
    const over = Math.abs(x) < pool + 0.05;
    const long = over ? half - pool : 2 * half;
    for (const z of over ? [-1, 1] : [0]) {
      f.box(PLANK, [wide - 0.018, 0.07, long - 0.05 * f.random()], {
        at: [x, top - 0.035 - 0.012 * f.random(), z * (half + pool) * 0.5],
        grain: 0.16,
      });
    }
  }
  // A kerb round the pool, for the toes.
  for (const side of [-1, 1]) {
    f.panel(ORANGE, [0.12, 0.16, 2 * pool + 0.24], { at: [side * (pool + 0.06), top + 0.08, 0] });
    f.panel(ORANGE, [2 * pool, 0.16, 0.12], { at: [0, top + 0.08, side * (pool + 0.06)] });
  }
  // Posts and two wires round the outside, open where the ladder is.
  const posts: Vec3[] = [];
  for (let i = 0; i <= 4; i++) {
    const along = -half + 0.12 + (i * (2 * half - 0.24)) / 4;
    posts.push([-half + 0.1, 0, along], [half - 0.1, 0, along]);
    if (i > 0 && i < 4) posts.push([along, 0, half - 0.1]);
  }
  posts.push([-0.7, 0, -half + 0.1], [0.7, 0, -half + 0.1]);
  for (const [x, , z] of posts) f.tube(STEEL, 0.028, 0.034, 1.02, 7, { at: [x, top + 0.51, z] });
  for (const y of [top + 0.98, top + 0.55]) {
    const edge = half - 0.1;
    for (const side of [-1, 1]) {
      rod(f, STEEL, [side * edge, y, -edge], [side * edge, y, edge], 0.014, 5);
      rod(f, STEEL, [side * 0.7, y, -edge], [side * edge, y, -edge], 0.014, 5);
    }
    rod(f, STEEL, [-edge, y, edge], [edge, y, edge], 0.014, 5);
  }
  // The ladder, well down into the water.
  for (const side of [-1, 1])
    rod(f, STEEL, [side * 0.27, -2.6, -half - 0.12], [side * 0.27, top + 1, -half - 0.12], 0.032);
  for (let y = -2.4; y < top + 0.1; y += 0.31)
    rod(f, STEEL, [-0.27, y, -half - 0.12], [0.27, y, -half - 0.12], 0.02, 6);
  // Cheeks for the drum, and the box with the works in it. The swell does the winding.
  const [, high, back] = DRUM.at;
  for (const side of [-1, 1]) {
    f.panel(CREAM, [0.14, 1.5, 1.1], { at: [side * (DRUM.wide / 2 + 0.16), top + 0.72, back] });
    f.tube(DARK, 0.16, 0.16, 0.22, 12, {
      at: [side * (DRUM.wide / 2 + 0.2), high, back],
      turn: [0, 0, PI / 2],
    });
  }
  f.panel(CREAM, [0.8, 1.05, 0.95], { at: [-1.75, top + 0.53, back] }, 0.06);
  f.panel(DARK, [0.5, 0.3, 0.05], { at: [-1.75, top + 0.72, back - 0.49] });
  rod(f, RUST, [-1.75, top + 0.5, back + 0.2], [-1.75, -7.4, half - 0.65], 0.06);
  // Whatever a float like this has standing about.
  f.panel(STEEL, [1.1, 0.5, 0.55], { at: [2.75, top + 0.26, 3.6], turn: [0, 0.06, 0] });
  f.tube(ORANGE, 0.2, 0.2, 0.7, 12, { at: [3.75, top + 0.35, 1.2] });
  f.tube(ORANGE, 0.2, 0.2, 0.7, 12, { at: [3.72, top + 0.35, 0.72], tip: 0xa04e24 });
  for (let i = 0; i < 4; i++)
    f.hoop(0x9b8b62, 0.32 - 0.02 * i, 0.045, 14, {
      at: [-3.6, top + 0.05 + 0.08 * i, -1.6],
      turn: [PI / 2, 0, i],
    });
  // The head of the frame, and what holds the wheel, the bell and the lamp.
  f.panel(ORANGE, [1.05, 0.16, 0.5], { at: [0, SHEAVE[1] + 0.62, 0] });
  for (const side of [-1, 1])
    f.panel(ORANGE, [0.09, 1.1, 0.42], { at: [side * 0.24, SHEAVE[1] + 0.1, 0] });
  for (const x of [-0.4, 0.4])
    rod(f, STEEL, [x, SHEAVE[1] + 0.6, 0], [x * 0.35, MAST[1] - 0.16, 0], 0.045);
  f.box(STEEL, [0.62, 0.05, 0.1], { at: [0, TOLL[1] + 0.42, 0] });
  f.tube(DARK, 0.2, 0.24, 0.1, 12, { at: [0, MAST[1] - 0.16, 0] });
  f.tube(DARK, 0.05, 0.21, 0.12, 12, { at: [0, MAST[1] + 0.24, 0] });
  for (let i = 0; i < 4; i++)
    f.tube(DARK, 0.014, 0.014, 0.36, 5, {
      at: [0.17 * cos(i * 1.57), MAST[1], 0.17 * sin(i * 1.57)],
    });
  // A post by the ladder with a word of advice on it.
  f.tube(STEEL, 0.03, 0.03, 1.35, 7, { at: [1.25, top + 0.67, -3.35] });
  f.panel(CREAM, [0.86, 0.46, 0.03], { at: [1.25, top + 1.42, -3.35], turn: [0.12, 0, 0] });
  return f.buildSmooth(0, 0.6);
}

/** What holds the ball together: a cap with the hatch, three bars round it, a ring, and the lead. */
function shell(): BufferGeometry {
  const f = new Forge();
  const R = GLASS + 0.05;
  f.part(new SphereGeometry(R, 30, 5, 0, 2 * PI, 0, 0.43), ORANGE, { grain: 0.03 });
  f.hoop(DARK, R * sin(0.43), 0.035, 30, { at: [0, R * cos(0.43), 0], turn: FLAT });
  f.hoop(BRASS, 0.33, 0.028, 22, { at: [0, R * cos(0.25) - 0.02, 0], turn: FLAT });
  // The wheel of the hatch, over the head of whoever sits here.
  f.hoop(CREAM, 0.13, 0.016, 18, { at: [0, 1.13, 0], turn: FLAT });
  for (const turn of [0, PI / 3, -PI / 3])
    f.tube(CREAM, 0.011, 0.011, 0.26, 6, { at: [0, 1.13, 0], turn: [PI / 2, 0, turn] });
  f.tube(BRASS, 0.03, 0.03, 0.2, 8, { at: [0, 1.22, 0] });
  f.tube(DARK, 0.12, 0.2, 0.16, 12, { at: [0, R + 0.05, 0] });
  f.part(new TorusGeometry(0.1, 0.03, 6, 14), STEEL, { at: [0, R + 0.2, 0] });
  const low = 2.68;
  const out = R + 0.035;
  for (let bar = 0; bar < 3; bar++) {
    const a = PI / 3 + (bar * 2 * PI) / 3;
    const at = (t: number): Vec3 => [out * sin(t) * cos(a), out * cos(t), out * sin(t) * sin(a)];
    for (let i = 0; i < 9; i++)
      rod(
        f,
        STEEL,
        at(0.42 + (i / 9) * (low - 0.42)),
        at(0.42 + ((i + 1) / 9) * (low - 0.42)),
        0.017,
        6,
      );
    // Arms from the bars hold the rail that the lamp runs on.
    const t = Math.acos(RAIL.y / out);
    rod(
      f,
      STEEL,
      at(t),
      [(RAIL.radius - 0.06) * cos(a), RAIL.y, (RAIL.radius - 0.06) * sin(a)],
      0.016,
      6,
    );
  }
  f.hoop(BRASS, Math.sqrt(R * R - 0.1764), 0.02, 40, { at: [0, -0.42, 0], turn: FLAT });
  f.hoop(STEEL, RAIL.radius - 0.06, 0.018, 40, { at: [0, RAIL.y, 0], turn: FLAT });
  f.hoop(DARK, out * sin(low), 0.05, 24, { at: [0, out * cos(low), 0], turn: FLAT });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 2 * PI;
    f.panel(
      LEAD,
      [0.32, 0.3, 0.22],
      { at: [0.68 * cos(a), -1.38, 0.68 * sin(a)], turn: [0, PI / 2 - a, 0], grain: 0.14 },
      0.05,
    );
  }
  // Four bottles between the lead, and the tins that the breath goes through.
  for (let i = 0; i < 3; i++) {
    const a = (i * 2 * PI) / 3 + 0.4;
    rod(
      f,
      CREAM,
      [1.02 * cos(a), -1.08, 1.02 * sin(a)],
      [0.99 * cos(a + 0.42), -1.1, 0.99 * sin(a + 0.42)],
      0.09,
      10,
    );
  }
  return f.buildSmooth(0, 0.6);
}

/** Everything that goes round with whoever sits in it. */
function seat(): BufferGeometry {
  const f = new Forge();
  f.tube(DARK, 0.2, 0.24, 0.06, 16, { at: [0, -1.12, 0.1] });
  f.tube(STEEL, 0.045, 0.045, 0.56, 10, { at: [0, -0.84, 0.12] });
  f.panel(0x5b3423, [0.44, 0.08, 0.42], { at: [0, -0.53, 0.14], grain: 0.05 }, 0.035);
  f.panel(
    0x5b3423,
    [0.4, 0.36, 0.06],
    { at: [0, -0.2, 0.42], turn: [0.16, 0, 0], grain: 0.05 },
    0.03,
  );
  for (const x of [-0.13, 0.13]) rod(f, STEEL, [x, -0.56, 0.3], [x, -0.05, 0.47], 0.013, 6);
  // Somewhere for the feet, with nothing in between them.
  for (const x of [-1, 1]) {
    rod(f, STEEL, [x * 0.05, -1.08, 0], [x * 0.15, -1.0, -0.44], 0.016, 6);
    f.panel(DARK, [0.13, 0.02, 0.3], { at: [x * 0.15, -0.965, -0.46] }, 0.008);
  }
  // Two arms come up out of the foot of the seat and carry the bench with the dials.
  for (const x of [-1, 1]) {
    rod(f, STEEL, [x * 0.1, -1.0, -0.05], [x * 0.36, -0.62, -0.2], 0.016, 6);
    rod(f, STEEL, [x * 0.36, -0.62, -0.2], [x * 0.36, -0.38, -0.34], 0.016, 6);
    rod(f, STEEL, [x * 0.36, -0.38, -0.34], [x * 0.24, -0.33, -0.61], 0.013, 6);
  }
  rod(f, STEEL, [-0.24, -0.33, -0.61], [0.24, -0.33, -0.61], 0.013, 6);
  // The box that the lever of the winch stands in, and the stalk with the handle of the lamp.
  const [lx, ly, lz] = LEVER.at;
  f.panel(CREAM, [0.09, 0.1, 0.2], { at: [lx - 0.02, ly - 0.04, lz] }, 0.02);
  f.tube(BRASS, 0.028, 0.028, 0.1, 12, { at: [lx, ly + 0.02, lz], turn: [0, 0, PI / 2] });
  const [hx, hy, hz] = HANDLE;
  f.panel(CREAM, [0.09, 0.08, 0.14], { at: [hx + 0.01, hy - 0.2, hz + 0.02] }, 0.02);
  return f.buildSmooth(0, 0.6, 4);
}
function dialCases(): BufferGeometry {
  const f = new Forge();
  const holder = new Object3D();
  for (const { at, radius } of DIALS) {
    holder.position.fromArray(at);
    holder.lookAt(EYES);
    const n = new Vector3(0, 0, 1).applyQuaternion(holder.quaternion);
    const { x, y, z } = new Euler().setFromQuaternion(new Quaternion().setFromUnitVectors(Y, n));
    const back = new Vector3(...at).addScaledVector(n, -0.032);
    f.tube(DARK, radius + 0.012, radius, 0.055, 26, { at: back.toArray(), turn: [x, y, z] });
    const ring = new Euler().setFromQuaternion(holder.quaternion);
    f.hoop(BRASS, radius + 0.004, 0.0085, 28, {
      at: new Vector3(...at).addScaledVector(n, 0.003).toArray(),
      turn: [ring.x, ring.y, ring.z],
    });
    rod(f, STEEL, back.toArray(), [at[0], -0.33, -0.61], 0.011, 6);
  }
  return f.buildSmooth(0, 0.6, 4);
}

/** Pixels of the sheet with the three faces, and of the word of advice under them. */
const FACE = 256;
/** How tall the plate under the dials is for its width. */
const PLATE = 0.42;
function prints(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 3 * FACE;
  canvas.height = 2 * FACE;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  const c = canvas.getContext('2d');
  if (!c) return texture;
  const faces = [
    { title: 'metres', by: 250, end: ENDS.depth, say: (x: number) => String(x) },
    { title: 'tonnes on the cable', by: 2, end: ENDS.pull, say: (x: number) => String(x) },
    { title: 'water going up', by: 2, end: ENDS.draught, say: (x: number) => String(x) },
  ];
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (const [i, { title, by, end, say }] of faces.entries()) {
    const [x, y] = [(i + 0.5) * FACE, FACE / 2];
    c.fillStyle = '#060a08';
    c.fillRect(i * FACE, 0, FACE, FACE);
    c.strokeStyle = c.fillStyle = '#ffffff';
    const fine = end / 20;
    for (let k = 0; k <= 20; k++) {
      const a = PI / 2 + needle((k * fine) / end);
      const main = Math.abs((k * fine) % by) < 1e-6;
      c.lineWidth = main ? 6 : 2.5;
      c.beginPath();
      c.moveTo(x + 114 * cos(a), y - 114 * sin(a));
      c.lineTo(x + (main ? 94 : 103) * cos(a), y - (main ? 94 : 103) * sin(a));
      c.stroke();
    }
    c.font = '600 33px Saira, sans-serif';
    for (let n = 0; n <= end; n += by) {
      const a = PI / 2 + needle(n / end);
      c.fillText(say(n), x + 71 * cos(a), y - 71 * sin(a));
    }
    c.font = '600 19px Saira, sans-serif';
    const words = title.split(' ');
    const lines =
      words.length > 2 ? [words.slice(0, -2).join(' '), words.slice(-2).join(' ')] : [title];
    for (const [k, line] of lines.entries()) c.fillText(line, x, y + 66 + 21 * k);
  }
  c.fillStyle = '#d8cdb1';
  c.fillRect(0, FACE, 2 * FACE, FACE);
  c.fillStyle = '#17222d';
  c.font = '700 74px Saira, sans-serif';
  c.fillText('Bauble', FACE, FACE + 62);
  c.font = '600 30px Saira, sans-serif';
  c.fillText('Diving bell. Seats one.', FACE, FACE + 126);
  c.fillText('The lever lowers it. So does everything else.', FACE, FACE + 170);
  c.fillText('Mind the glass.', FACE, FACE + 214);
  // The plate under the dials, in the same paint as they are.
  c.fillStyle = '#060a08';
  c.fillRect(2 * FACE, FACE, FACE, FACE);
  c.fillStyle = c.strokeStyle = '#ffffff';
  c.lineWidth = 3;
  c.strokeRect(2 * FACE + 7, FACE + 7, FACE - 14, PLATE * FACE - 14);
  c.font = '700 25px Saira, sans-serif';
  c.fillText('If the water stops', 2.5 * FACE, FACE + 34);
  c.font = '600 22px Saira, sans-serif';
  for (const [i, line] of ['Lamp out. Hold your', 'breath. Touch nothing.'].entries())
    c.fillText(line, 2.5 * FACE, FACE + 64 + 25 * i);
  return texture;
}
function printed(
  texture: CanvasTexture,
  wide: number,
  tall: number,
  [x, y, w, h]: readonly [number, number, number, number],
) {
  const shape = new PlaneGeometry(wide, tall);
  const uv = shape.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, x + uv.getX(i) * w, 1 - y - h + uv.getY(i) * h);
  const mesh = new Mesh(shape, new MeshBasicMaterial({ map: texture, fog: false }));
  return mesh;
}

/** What there is to see of it, all of it built before the game begins. */
export interface Showing {
  readonly dt: number;
  readonly now: number;
  /** How far the seat has turned to the left, and how far they look up. */
  readonly turned: number;
  readonly looks: { readonly yaw: number; readonly pitch: number };
  readonly out: number;
  readonly pull: number;
  readonly draught: number;
  /** Where the lever stands, from -1 to 1. */
  readonly lever: number;
  /** How bright the lamp is, and how much of it comes back from the water, from 0 to 1. */
  readonly lamp: number;
  /** Daylight at the ball, as a colour. */
  readonly day: Vector3;
  readonly mist: number;
  /** The slow lamp on the mast. */
  readonly beacon: number;
  readonly squeeze: number;
  readonly cracks: readonly (readonly [number, number, number, number])[];
  /** Rings that something has left on the outside of the glass: where, and how wide. */
  readonly marks: readonly (readonly [number, number, number, number])[];
}

export class BellModel {
  readonly float = new Group();
  readonly ball = new Group();
  private readonly swivel = new Group();
  private readonly head = new Group();
  private readonly lever = new Group();
  private readonly drum: Mesh;
  private readonly wheel: Mesh;
  readonly toll: Group;
  private readonly cable: Mesh;
  private readonly lead: Mesh;
  private readonly glass = new Glass();
  private readonly iron = gleams([5, 0.6]);
  private readonly around = gleams([5, 1.2]);
  private readonly deck = gleams([0.02, 0.05]);
  private readonly materials: readonly MeshStandardMaterial[];
  private readonly texture = prints();
  private readonly faces: Mesh<PlaneGeometry, MeshBasicMaterial>[] = [];
  private readonly needles = new InstancedMesh(
    new PlaneGeometry(1, 1),
    new MeshBasicMaterial({ fog: false, color: GREEN }),
    3,
  );
  private readonly lens: Mesh<CircleGeometry, MeshBasicMaterial>;
  private readonly bulb: Mesh<SphereGeometry, MeshBasicMaterial>;
  private readonly spots: Object3D[] = [];
  private readonly shown = { depth: 0, pull: 0.05, draught: 0 };
  readonly handles: Handles;
  /** What lights up whatever is right outside, in the frame of the ball. */
  readonly lit = {
    ...{ dialsAt: new Vector3(), dials: 1, lampAt: new Vector3() },
    ...{ lamp: new Vector3(), nest: new Vector3() },
  };
  private pulls: [number, number] = [0, 0];

  constructor() {
    const { around, deck, float, ball, swivel, head, iron, lever, spots } = this;
    const [skin, seated, wood] = (this.materials = [
      ironwork(iron, { side: DoubleSide }),
      ironwork(around),
      ironwork(deck, { roughness: 0.85, metalness: 0.05 }),
    ]);
    float.position.set(HUNG[0], 0, HUNG[2]);
    const body = new Mesh(floats(), wood);
    body.name = 'bell-float';
    float.add(body);
    const spool = new Forge();
    for (const side of [-1, 1])
      spool.tube(ORANGE, DRUM.radius + 0.28, DRUM.radius + 0.28, 0.07, 26, {
        at: [side * (DRUM.wide / 2), 0, 0],
        turn: [0, 0, PI / 2],
      });
    for (let i = 0; i < 27; i++)
      spool.hoop(i % 2 ? 0x31383a : 0x3a4244, DRUM.radius, 0.045, 22, {
        at: [-DRUM.wide / 2 + 0.08 + i * 0.067, 0, 0],
        turn: [0, PI / 2, 0],
      });
    spool.box(CREAM, [0.05, 0.5, 0.1], { at: [DRUM.wide / 2 + 0.03, 0.82, 0] });
    this.drum = new Mesh(spool.buildSmooth(0, 0.6), wood);
    this.drum.position.set(...DRUM.at);
    const round = new Forge();
    round.hoop(DARK, 0.42, 0.07, 26, { turn: [0, PI / 2, 0] });
    for (let i = 0; i < 5; i++) round.box(STEEL, [0.05, 0.8, 0.07], { turn: [(i * PI) / 5, 0, 0] });
    round.tube(BRASS, 0.09, 0.09, 0.4, 12, { turn: [0, 0, PI / 2] });
    this.wheel = new Mesh(round.buildSmooth(0, 0.6), wood);
    // The cable comes off the near side of the wheel, right over the ball.
    this.wheel.position.set(SHEAVE[0], SHEAVE[1], SHEAVE[2] + 0.42);
    this.toll = new Group();
    this.toll.position.set(TOLL[0], TOLL[1] + 0.4, TOLL[2]);
    const ding = new Forge();
    ding.tube(BRASS, 0.12, 0.28, 0.36, 18, { at: [0, -0.24, 0], tip: 0x8a6c37 });
    ding.part(new SphereGeometry(0.12, 14, 5, 0, 2 * PI, 0, PI / 2), BRASS, { at: [0, -0.06, 0] });
    ding.hoop(BRASS, 0.28, 0.025, 18, { at: [0, -0.42, 0], turn: FLAT });
    ding.gem(DARK, 0.06, { at: [0, -0.46, 0] });
    this.toll.add(new Mesh(ding.buildSmooth(0, 0.6), wood));
    // From the wheel back down to the drum.
    const lead = new Forge();
    rod(
      lead,
      0x2e3436,
      [0, SHEAVE[1], SHEAVE[2] + 0.84],
      [0, DRUM.at[1] + 0.2, DRUM.at[2] - DRUM.radius],
      0.035,
      6,
    );
    this.lead = new Mesh(lead.buildSmooth(), wood);
    const sign = printed(this.texture, 0.8, 0.4, [0, 0.5, 2 / 3, 0.5]);
    sign.position.set(1.25, DECK.top + 1.42, STEP[2] - 0.167);
    sign.rotation.set(0.12, PI, 0);
    const again = sign.clone();
    again.position.z = STEP[2] - 0.133;
    again.rotation.set(0.12, 0, 0);
    this.signs = [sign, again];
    this.bulb = new Mesh(
      new SphereGeometry(0.12, 12, 8),
      new MeshBasicMaterial({ fog: false, color: 0xffffff }),
    );
    this.bulb.position.set(...MAST);
    float.add(this.drum, this.wheel, this.toll, this.lead, sign, again, this.bulb);

    const strand = new CylinderGeometry(0.035, 0.035, 1, 7, 1, true);
    strand.translate(0, 0.5, 0);
    const twist = new Forge();
    twist.part(strand, 0x2e3436);
    this.cable = new Mesh(twist.buildSmooth(), wood);
    this.cable.name = 'bell-cable';
    this.cable.frustumCulled = false;

    const hull = new Mesh(shell(), skin);
    hull.name = 'bell-shell';
    const chair = new Mesh(seat(), seated);
    const cases = new Mesh(dialCases(), seated);
    swivel.add(chair, cases);
    const sheet: readonly (readonly [number, number, number, number])[] = [0, 1, 2].map((i) => [
      i / 3,
      0,
      1 / 3,
      0.5,
    ]);
    for (const [i, { at, radius }] of DIALS.entries()) {
      const face = printed(this.texture, 2 * radius, 2 * radius, sheet[i] ?? [0, 0, 1, 1]);
      face.geometry.dispose();
      face.geometry = new CircleGeometry(radius, 30) as unknown as PlaneGeometry;
      const uv = face.geometry.getAttribute('uv');
      for (let k = 0; k < uv.count; k++) uv.setXY(k, (i + uv.getX(k)) / 3, 0.5 + uv.getY(k) / 2);
      face.position.fromArray(at);
      face.lookAt(EYES);
      this.faces.push(face);
      swivel.add(face);
    }
    const plate = printed(this.texture, 0.2, 0.2 * PLATE, [2 / 3, 0.5, 1 / 3, 0.5 * PLATE]);
    plate.position.set(0, -0.345, -0.575);
    plate.lookAt(EYES);
    this.faces.push(plate);
    this.needles.frustumCulled = false;
    swivel.add(plate, this.needles);
    // The lever of the winch, with a ball on its end like that of a slot machine.
    const stick = new Forge();
    stick.tube(STEEL, 0.009, 0.012, LEVER.long, 8, { at: [0, LEVER.long / 2, 0] });
    stick.part(new SphereGeometry(0.027, 14, 10), ORANGE, {
      at: [0, LEVER.long + 0.01, 0],
      grain: 0.02,
    });
    lever.position.set(...LEVER.at);
    lever.add(new Mesh(stick.buildSmooth(0, 0.6, 4), seated));
    const grip = new Forge();
    grip.tube(DARK, 0.017, 0.019, 0.12, 10, { at: [0, 0, 0] });
    grip.tube(STEEL, 0.01, 0.01, 0.14, 8, { at: [0, -0.12, 0.004] });
    grip.box(BRASS, [0.012, 0.03, 0.02], { at: [0, 0.03, -0.024] });
    const handle = new Mesh(grip.buildSmooth(0, 0.6, 4), seated);
    handle.position.set(...HANDLE);
    swivel.add(lever, handle);
    // The lamp on its rail.
    const can = new Forge();
    can.tube(CREAM, 0.15, 0.1, 0.24, 18, { at: [0, 0, 0.05], turn: [-PI / 2, 0, 0] });
    can.hoop(BRASS, 0.15, 0.016, 20, { at: [0, 0, -0.07] });
    can.tube(DARK, 0.05, 0.08, 0.1, 10, { at: [0, 0, 0.2], turn: [PI / 2, 0, 0] });
    for (const x of [-1, 1]) can.box(STEEL, [0.014, 0.05, 0.26], { at: [x * 0.17, 0, 0.1] });
    head.add(new Mesh(can.buildSmooth(0, 0.6), skin));
    this.lens = new Mesh(
      new CircleGeometry(0.138, 20),
      new MeshBasicMaterial({ fog: false, color: 0xffffff }),
    );
    this.lens.position.z = -0.078;
    this.lens.rotation.y = PI;
    head.add(this.lens);
    ball.add(hull, swivel, head, this.glass.mesh);

    const spot = (parent: Object3D, at: Vec3, turn: Vec3 = [0, 0, 0]) => {
      const one = new Object3D();
      one.position.set(...at);
      one.rotation.set(...turn);
      parent.add(one);
      spots.push(one);
      return one;
    };
    const { pulls } = this;
    this.handles = {
      seat: swivel,
      grips: [spot(lever, [0, LEVER.long - 0.035, 0]), spot(handle, [0, -0.005, 0])],
      soles: [spot(swivel, SOLES[0]), spot(swivel, SOLES[1])],
      get triggers() {
        return pulls;
      },
    };
    this.deck.at.value[0].set(...MAST);
    this.deck.at.value[1].set(0, HUNG[1] + RAIL.y, -RAIL.radius);
  }
  private readonly signs: readonly Mesh<PlaneGeometry, MeshBasicMaterial>[];

  /** Everything that it has in the world. */
  get parts(): readonly Object3D[] {
    return [this.float, this.ball, this.cable];
  }

  private readonly spin = new Matrix4();
  private readonly place = new Matrix4();
  private readonly colour = new Vector3();
  private readonly lampAt = new Vector3();

  /** Where the lamp is, and which way it shines, in the world. */
  beam(position: Vector3, direction: Vector3): void {
    const { head } = this;
    head.updateWorldMatrix(true, false);
    head.getWorldDirection(direction).negate();
    position.setFromMatrixPosition(head.matrixWorld).addScaledVector(direction, 0.2);
  }

  update({
    dt,
    now,
    turned,
    looks,
    out,
    pull,
    draught,
    lever,
    lamp,
    day,
    mist,
    beacon,
    squeeze,
    cracks,
    marks,
  }: Showing): void {
    const { around, cable, colour, deck, head, iron, lampAt, needles, place, shown, spin, swivel } =
      this;
    const follow = (rate: number) => 1 - Math.exp(-rate * dt);
    swivel.rotation.y = turned;
    // It is pushed round by hand, so it comes after the eyes.
    const a = looks.yaw - RAIL.aside;
    lampAt.set(-RAIL.radius * sin(a), RAIL.y, -RAIL.radius * cos(a));
    head.position.copy(lampAt);
    head.rotation.set(min(TIPS[1], max(TIPS[0], looks.pitch)), looks.yaw + 0.05, 0, 'YXZ');
    this.lever.rotation.x += (-lever * LEVER.throw - this.lever.rotation.x) * follow(9);
    this.pulls[1] = squeeze;

    // Needles that hang a little behind, and shake when something shakes the cable.
    shown.depth += (max(0, out - HUNG[1]) / ENDS.depth - shown.depth) * follow(4);
    shown.pull += (pull / ENDS.pull - shown.pull) * follow(7);
    shown.draught += (draught / ENDS.draught - shown.draught) * follow(1.8);
    for (const [i, { name, radius }] of DIALS.entries()) {
      const face = this.faces[i];
      if (!face) continue;
      face.updateMatrix();
      spin
        .makeRotationZ(needle(shown[name]))
        .multiply(place.makeScale(0.0062, radius * 0.98, 1))
        .setPosition(0, 0, 0.0035);
      const reach = place.makeTranslation(0, 0.36, 0);
      needles.setMatrixAt(i, spin.multiply(reach).premultiply(face.matrix));
    }
    needles.instanceMatrix.needsUpdate = true;
    const glow = 0.5 + 0.03 * sin(now * 7.1) * sin(now * 2.3);
    for (const face of this.faces) face.material.color.copy(GREEN).multiplyScalar(glow);
    needles.material.color.copy(GREEN).multiplyScalar(glow * 1.25);

    // What the dials and the lamp light up of all this. Water throws much of a lamp back.
    colour.set(1, 0.93, 0.78).multiplyScalar(lamp);
    const c = cos(turned);
    const s = sin(turned);
    iron.at.value[0].set(-0.6 * s, -0.12, -0.6 * c);
    iron.tint.value[0].set(0.1, 0.42, 0.19).multiplyScalar(0.55);
    iron.at.value[1].copy(lampAt).multiplyScalar(1.25);
    this.lit.dialsAt.copy(iron.at.value[0]);
    this.lit.lampAt.copy(lampAt).multiplyScalar(1.12);
    this.lit.lamp.copy(colour);
    iron.tint.value[1].copy(colour).multiplyScalar(0.62);
    around.at.value[0].set(0, -0.1, -0.52);
    around.tint.value[0].set(0.1, 0.42, 0.19).multiplyScalar(0.55);
    around.at.value[1].set(0.8, 0.1, -1.9);
    around.tint.value[1].copy(colour).multiplyScalar(0.5);
    deck.tint.value[0].set(1, 0.82, 0.55).multiplyScalar(0.55 * beacon);
    deck.tint.value[1].copy(colour).multiplyScalar(out < 12 ? 0.6 : 0);
    this.lens.material.color.setRGB(1, 0.95, 0.84).multiplyScalar(0.03 + 2.6 * lamp);
    this.bulb.material.color.setRGB(1, 0.84, 0.58).multiplyScalar(0.12 + 2.4 * beacon);
    for (const { material } of this.signs)
      material.color.setScalar(min(1, 0.05 + 0.4 * beacon + day.y));

    this.glass.update(dt, now, {
      dials: 1,
      lamp: colour.multiplyScalar(0.28),
      lampAt,
      day,
      turned,
      mist,
      cracks,
      marks,
    });

    // The cable from the ball up to the wheel, and as much on the drum as is not in the water.
    const { ball } = this;
    const top = colour.set(0, 1.5, 0).applyQuaternion(ball.quaternion).add(ball.position);
    cable.position.copy(top);
    cable.scale.set(1, max(0.01, SHEAVE[1] - top.y), 1);
    cable.quaternion.setFromUnitVectors(
      Y,
      lampAt.set(HUNG[0] - top.x, max(0.01, SHEAVE[1] - top.y), HUNG[2] - top.z).normalize(),
    );
    this.drum.rotation.x = -out / DRUM.radius;
    this.wheel.rotation.x = -out / 0.42;
  }
  /** The end of the cable that is still on the drum, for a ball that has none any more. */
  hang(whole: boolean): void {
    this.cable.visible = whole;
  }

  dispose(): void {
    for (const root of this.parts)
      root.traverse((one) => {
        if (one instanceof Mesh) (one.geometry as BufferGeometry).dispose();
      });
    for (const material of this.materials) material.dispose();
    for (const { material } of [...this.faces, ...this.signs, this.needles, this.lens, this.bulb])
      material.dispose();
    this.texture.dispose();
    this.glass.dispose();
  }
}
