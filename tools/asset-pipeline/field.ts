import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { encodeMesh } from './model';

// Millimetres around the wrist, tool grip, eye and hip pivots. The camera faces −Z.
type Point = [number, number, number];
type Section = [depth: number, rx: number, ry: number, tint: number, dx?: number, dy?: number];
const gasket = 0x192533,
  liner = 0x31404c,
  weave = 0x436275,
  enamel = 0xe9e1c7,
  lip = 0xadad96,
  copper = 0xc46b44,
  orange = 0xf8944b,
  glass = 0x083849,
  aqua = 0x8dffe4;

class Part {
  constructor(private readonly machined = false) {}
  private xyz: number[] = [];
  private rgb: number[] = [];
  private face(a: Point, b: Point, c: Point, tint: number) {
    const colour = new Color(tint);
    for (const p of [a, b, c]) {
      this.xyz.push(p[0] / 1000, p[1] / 1000, p[2] / 1000);
      this.rgb.push(colour.r, colour.g, colour.b);
    }
  }

  // Sweep elliptical or chamfered sections. A row's colour belongs to the
  // band leading up to it. Both caps share the respective end colour.
  shell([x, y, z]: Point, rows: Section[], sides = 8, upright = false, squared = false) {
    if (this.machined) sides *= 3;
    const point = ([d, u, v, , dx = 0, dy = 0]: Section, i: number): Point => {
      const angle = ((i + 0.5) * Math.PI * 2) / sides;
      const edge = (n: number) => (squared ? Math.sign(n) * Math.abs(n) ** 0.36 : n);
      const a = dx + u * edge(Math.cos(angle)),
        b = dy + v * edge(Math.sin(angle));
      return upright ? [x + a, y + d, z - b] : [x + a, y + b, z + d];
    };
    for (const [j, row] of rows.entries()) {
      const prev = rows[j - 1];
      for (let i = 0; i < sides; i++) {
        const a = point(row, i),
          b = point(row, i + 1);
        if (prev) {
          const c = point(prev, i),
            d = point(prev, i + 1);
          this.face(c, d, b, row[3]);
          this.face(c, b, a, row[3]);
        }
        if (i > 0 && i < sides - 1) {
          if (j === 0) this.face(point(row, 0), b, a, row[3]);
          if (j === rows.length - 1) this.face(point(row, 0), a, b, row[3]);
        }
      }
    }
  }

  panel(center: Point, w: number, h: number, d: number, tint: number) {
    if (this.machined) {
      const bevel = Math.min(w, h, d) * 0.16;
      this.shell(
        center,
        [
          [-d / 2, w / 2 - bevel, h / 2 - bevel, liner],
          [-d / 2 + bevel, w / 2, h / 2, tint],
          [d / 2 - bevel, w / 2, h / 2, tint],
          [d / 2, w / 2 - bevel, h / 2 - bevel, tint],
        ],
        6,
        false,
        true,
      );
      return;
    }
    this.shell(
      center,
      [
        [-d / 2, w * Math.SQRT1_2, h * Math.SQRT1_2, tint],
        [d / 2, w * Math.SQRT1_2, h * Math.SQRT1_2, tint],
      ],
      4,
    );
  }

  rivet(x: number, y: number, z: number, r: number) {
    this.shell(
      [x, y, z],
      [
        [-r * 0.45, r, r, gasket],
        [0, r, r, liner],
        [r * 0.23, r * 0.78, r * 0.78, lip],
        [r * 0.24, r * 0.38, r * 0.38, gasket],
      ],
      4,
    );
  }

  finish(node: string) {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.xyz, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.rgb, 3));
    geometry.computeVertexNormals();
    return { node, geometry, tint: '#ffffff' };
  }
}

function glove(grip: boolean) {
  const p = new Part(true),
    sign = grip ? 1 : -1;
  p.shell(
    [0, 0, 0],
    [
      [-50, 19, 39, liner, sign * 7],
      [-36, 27, 47, weave, sign * 5],
      [5, 23, 45, weave],
      [35, 26, 36, liner],
      [49, 33, 38, gasket],
      [57, 37, 42, liner],
      [63, 37, 42, gasket],
      [68, 48, 50, lip],
      [75, 50, 52, enamel],
      [80, 50, 52, orange],
      [85, 48, 50, gasket],
      [92, 51, 53, lip],
      [122, 54, 56, enamel],
      [128, 53, 56, copper],
      [136, 54, 57, orange],
      [141, 51, 54, gasket],
      [152, 48, 50, liner],
      [164, 55, 57, weave],
      [170, 54, 56, liner],
      [180, 56, 58, weave],
      [238, 62, 64, weave],
      [290, 70, 72, liner],
    ],
    12,
  );
  // Four staggered fingers with separate rubber tips and contrasting knuckle pads.
  for (const [i, length] of [76, 85, 78, 61].entries()) {
    const y = 32 - 21 * i,
      s = grip ? 0.73 : 1,
      end = -38 - length * s;
    const shift = grip ? 0 : (1.5 - i) * 11;
    const curl = grip ? -15 : 6 + i * 5;
    p.shell(
      [0, y, 0],
      [
        [end, 6, 7, gasket, curl, y * 0.025 + shift],
        [end + 7, 10, 9, liner, curl + sign * 8, shift],
        [end + 18, 11, 10, gasket, grip ? 7 : i * 4 - 4, shift * 0.8],
        [end + 24, 11, 10, lip, grip ? 18 : i * 4 - 9, shift * 0.6],
        [-54, 12, 10, weave, sign * 20, shift * 0.2],
        [-38, 13, 11, liner, sign * 17],
        [-27, 11, 10, weave, sign * 16],
      ],
      6,
    );
    p.panel([sign * 29, y, -44], 7, 15, 20, i === 0 ? orange : lip);
  }
  // Thumb crosses the handle on the gripping hand, splays out on the free one.
  p.shell(
    [0, 0, 0],
    [
      [-77, 8, 9, gasket, grip ? -23 : 56, grip ? 25 : 47],
      [-62, 12, 12, liner, grip ? -33 : 53, grip ? 32 : 48],
      [-41, 14, 14, weave, grip ? -35 : 45, 39],
      [-14, 16, 20, liner, -sign * 24, 23],
      [16, 11, 14, gasket, -sign * 15, 18],
    ],
  );
  p.panel([sign * 26, 0, -6], 9, 59, 43, liner);
  p.panel([sign * 31, 4, -8], 5, 40, 30, enamel);
  p.panel([sign * 34, 11, -8], 3, 5, 22, copper);
  // Stitched rails along the glove back and segmented knuckle protectors.
  for (const side of [-1, 1]) {
    p.panel([sign * 32, side * 25, -6], 4, 4, 47, gasket);
    for (let j = 0; j < 8; j++) p.panel([sign * 34, side * 25, -25 + j * 5.6], 1.8, 2, 3, lip);
  }
  for (let i = 0; i < 4; i++) {
    const y = 32 - i * 21;
    for (let k = 0; k < 3; k++)
      p.panel([sign * 33, y, -49 + k * 5.5], 2.6, 11, 2.7, k === 2 ? copper : gasket);
  }
  for (let j = 0; j < 20; j++) {
    const angle = (j * Math.PI) / 10;
    p.shell(
      [51 * Math.cos(angle), 54 * Math.sin(angle), 0],
      [
        [93, 2, 2, liner],
        [99, 3.2, 3.2, lip],
        [118, 3.2, 3.2, j % 5 === 0 ? orange : liner],
        [123, 2, 2, liner],
      ],
      4,
    );
  }
  return p.finish(grip ? 'grip' : 'open-glove');
}

function tool(receiver: boolean) {
  const p = new Part(true);
  p.shell(
    [0, 0, -62],
    [
      [-64, 27, 24, gasket],
      [-53, 28, 25, orange],
      [-48, 22, 21, liner],
      [44, 22, 21, gasket],
      [60, 34, 31, liner],
      [77, 34, 31, copper],
    ],
    8,
    true,
    true,
  );
  if (receiver) {
    // Open tuning fork and a round instrument against the squared scanner housing.
    p.shell(
      [0, 125, -63],
      [
        [-52, 49, 61, weave],
        [-41, 60, 70, lip],
        [22, 60, 70, enamel],
        [28, 56, 66, copper],
        [33, 51, 62, liner],
      ],
      12,
      false,
      true,
    );
    for (const side of [-1, 1]) {
      p.shell(
        [side * 39, 0, -66],
        [
          [171, 16, 25, gasket],
          [200, 13, 17, weave],
          [212, 12, 14, orange],
          [254, 7, 10, liner],
          [263, 7, 10, lip],
          [269, 5, 8, enamel],
        ],
        8,
        true,
      );
    }
    p.shell(
      [0, 128, 0],
      [
        [-32, 49, 49, gasket],
        [-22, 50, 50, lip],
        [-15, 48, 48, enamel],
        [-12, 43, 43, liner],
        [-10, 40, 40, glass],
      ],
      24,
    );
    for (let i = -3; i <= 3; i++)
      p.panel([i * 8, 128, -8], 4, [40, 17, 31, 11][Math.abs(i)] ?? 10, 4, aqua);
    for (const i of [-1, 0, 1]) p.panel([i * 14, 76, -25], 10, 5, 14, i === 1 ? orange : gasket);
  } else {
    // Keep the palm and handle fixed. Carry the display forward so its
    // bottom graduation stays in the 58 degree foreground view at rest.
    p.shell(
      [0, 118, -33],
      [
        [-207, 41, 41, glass],
        [-199, 53, 53, gasket],
        [-185, 55, 55, liner],
        [-180, 56, 56, gasket],
        [-163, 55, 55, copper],
        [-156, 54, 54, orange],
        [-144, 53, 53, liner],
        [-101, 52, 52, weave],
      ],
      16,
    );
    p.shell(
      [0, 116, -39],
      [
        [-133, 59, 42, liner],
        [-116, 77, 58, lip],
        [-72, 78, 59, enamel],
        [-65, 77, 58, copper],
        [-60, 78, 59, orange],
        [-24, 80, 60, enamel],
        [-18, 78, 58, liner],
        [-13, 79, 59, gasket],
        [4, 79, 58, enamel],
        [14, 74, 54, lip],
        [20, 72, 52, gasket],
      ],
      12,
      false,
      true,
    );
    // The dorsal rib catches the key light. Leave a dark seam between
    // the service plate and the ceramic shell, even in direct sun.
    p.panel([0, 174, -115], 40, 9, 78, liner);
    p.panel([0, 180, -116], 34, 5, 68, gasket);
    p.panel([0, 184, -135], 22, 4, 21, copper);
    for (let i = 0; i < 4; i++) p.panel([0, 184, -117 + 10 * i], 23, 4, 4, lip);
    p.panel([0, 121, -18], 128, 72, 7, glass);
    // Graduated reticle with an open centre. No simulated discovery state.
    for (let i = 0; i < 16; i++) {
      const t = (i * Math.PI) / 8;
      p.panel([22 * Math.cos(t), 121 + 22 * Math.sin(t), -13], 4, i % 4 === 0 ? 7 : 4, 3, aqua);
    }
    for (const side of [-1, 1]) {
      p.panel([side * 43, 121, -13], 21, 3, 3, aqua);
      p.panel([side * 69, 121, -30], 10, 51, 25, liner);
      for (let i = 0; i < 4; i++) p.panel([side * 69, 103 + i * 11, -16], 7, 4, 4, lip);
      // Pair of recessed side vents and a latch below the display rim.
      p.panel([side * 77, 117, -134], 6, 37, 33, liner);
      for (let i = 0; i < 3; i++) p.panel([side * 81, 107 + i * 10, -134], 4, 4, 26, gasket);
      p.panel([side * 79, 114, -79], 5, 27, 18, copper);
      p.panel([side * 82, 116, -79], 4, 18, 12, lip);
    }
    for (let i = 0; i < 4; i++)
      p.panel([-46 + i * 14, 76, -17], 10, 6, 5, i === 0 ? orange : weave);
    p.panel([42, 76, -16], 29, 8, 7, copper);
  }
  if (receiver) {
    for (let i = 0; i < 36; i++) {
      const a = (i * Math.PI) / 18;
      p.rivet(45 * Math.cos(a), 128 + 45 * Math.sin(a), -12, i % 3 === 0 ? 2.5 : 1.3);
    }
    for (const side of [-1, 1])
      for (let j = 0; j < 7; j++) {
        const y = 183 + j * 8,
          r = 15 - 0.43 * j;
        p.shell(
          [side * 39, 0, -66],
          [
            [y, r, r + 8, gasket],
            [y + 2, r, r + 8, j % 3 === 0 ? orange : lip],
          ],
          6,
          true,
        );
      }
  } else {
    // Quarter-turn fasteners, a recessed ceramic bezel, barrel cooling fins,
    // and twin vent rails with individually fitted louvres.
    for (const side of [-1, 1]) {
      for (const y of [82, 159]) p.rivet(side * 57, y, -15, 3.4);
      p.panel([side * 46, 172, -87], 18, 9, 91, gasket);
      for (let j = 0; j < 11; j++)
        p.panel([side * 46, 177, -125 + j * 7.4], 15, 4.5, 4, j % 5 === 0 ? copper : lip);
      p.panel([side * 71, 154, -83], 9, 9, 92, liner);
      for (const y of [88, 153]) p.panel([side * 36, y, -14], 35, 1.9, 2, 0x3e9c98);
      for (let i = 0; i < 9; i++)
        p.panel([side * (32 + 2.65 * i), 132, -14], 1.4, 2 + (i % 3), 2, 0x64c4b3);
    }
    for (let j = 0; j < 6; j++) {
      const z = -222 + j * 6;
      p.shell(
        [0, 118, 0],
        [
          [z, 54, 54, gasket],
          [z + 1.2, 57, 57, lip],
          [z + 2.8, 57, 57, liner],
        ],
        12,
      );
    }
    for (let i = 0; i < 32; i++) {
      const t = (i * Math.PI) / 16;
      p.panel(
        [29 * Math.cos(t), 121 + 29 * Math.sin(t), -13],
        1.4,
        i % 4 === 0 ? 3 : 1.4,
        1.8,
        0x60b4a5,
      );
    }
  }
  return p.finish(receiver ? 'held-receiver' : 'held-scanner');
}

function suit() {
  const p = new Part(true);
  p.shell(
    [0, 0, 228],
    [
      [-808, 188, 137, liner],
      [-752, 201, 149, gasket],
      [-715, 200, 151, weave],
      [-662, 168, 128, liner],
      [-520, 174, 139, weave],
      [-347, 204, 155, lip],
      [-329, 199, 149, enamel],
      [-320, 195, 145, copper],
      [-292, 181, 131, enamel],
      [-283, 178, 128, gasket],
      [-258, 163, 108, liner],
      [-246, 140, 96, gasket],
    ],
    12,
    true,
    true,
  );
  // Locking collar and a recessed centre zip, visible at steep pitch.
  p.panel([0, -405, 77], 47, 285, 35, liner);
  p.panel([0, -413, 57], 16, 229, 10, gasket);
  p.panel([0, -313, 61], 74, 48, 45, lip);
  p.panel([0, -304, 49], 48, 39, 29, copper);
  p.panel([0, -293, 48], 29, 18, 20, orange);
  for (const side of [-1, 1]) {
    p.panel([side * 118, -331, 99], 61, 68, 57, liner);
    p.panel([side * 118, -321, 75], 38, 63, 42, orange);
    p.panel([side * 118, -339, 57], 47, 23, 23, gasket);
  }
  p.panel([0, -730, 69], 112, 65, 53, lip);
  p.panel([0, -730, 38], 68, 38, 13, gasket);
  for (const side of [-1, 1]) {
    p.panel([side * 134, -486, 106], 47, 326, 40, gasket);
    p.panel([side * 134, -486, 81], 25, 300, 14, copper);
    p.panel([side * 134, -699, 66], 109, 156, 62, weave);
    p.panel([side * 134, -666, 30], 112, 52, 18, liner);
    p.panel([side * 134, -686, 21], 24, 41, 12, orange);
  }
  for (let i = 0; i < 26; i++) p.panel([i % 2 ? 4 : -4, -520 + 8 * i, 50], 8, 5, 5, lip);
  for (const side of [-1, 1])
    for (let i = 0; i < 6; i++) p.panel([side * 134, -602 + i * 41, 71], 38, 9, 6, liner);
  return p.finish('suit');
}

function leg() {
  const p = new Part(true);
  p.shell(
    [0, 0, 0],
    [
      [-810, 83, 135, gasket, 0, 44],
      [-774, 85, 146, liner, 0, 52],
      [-735, 83, 143, gasket, 0, 50],
      [-696, 79, 131, liner, 0, 42],
      [-672, 72, 93, copper, 0, 20],
      [-625, 72, 75, gasket],
      [-493, 76, 81, weave],
      [-454, 80, 83, liner],
      [-352, 84, 84, gasket],
      [-323, 89, 89, liner],
      [-110, 97, 102, weave],
      [0, 90, 90, liner],
    ],
    12,
    true,
    true,
  );
  p.panel([0, -396, -78], 129, 119, 49, lip);
  p.panel([0, -393, -106], 107, 92, 17, enamel);
  p.panel([0, -395, -117], 71, 8, 8, copper);
  p.panel([0, -180, -98], 121, 57, 16, liner);
  for (let i = 0; i < 5; i++) {
    p.panel([0, -562 + i * 14, -78], 98, 9, 13, liner);
    p.panel([0, -797 + i * 14, -186], 129, 8, 10, i === 3 ? copper : liner);
  }
  for (const side of [-1, 1]) for (const y of [-420, -365]) p.rivet(side * 39, y, -115, 5);
  return p.finish('leg');
}

export function fieldKitModel() {
  return encodeMesh(
    'field-kit',
    [glove(false), glove(true), tool(false), tool(true), suit(), leg()],
    'joint',
    65000,
  );
}

// All three modules use the same grip coordinates as the base instrument.
// Keep the rear of the module off the display glass and the near hand.
function lampModule() {
  const p = new Part();
  // Mounted beside the scanner barrel with a rear ring visible at rest.
  p.panel([-58, 156, -138], 54, 21, 74, liner);
  p.shell(
    [-72, 166, 0],
    [
      [-216, 20, 20, aqua],
      [-212, 24, 24, glass],
      [-203, 25, 25, lip],
      [-194, 25, 25, gasket],
      [-179, 24, 24, orange],
      [-167, 23, 23, copper],
      [-110, 22, 22, enamel],
      [-104, 24, 24, liner],
      [-97, 24, 24, orange],
      [-93, 21, 21, gasket],
      [-89, 17, 17, aqua],
      [-87, 10, 10, glass],
    ],
    12,
  );
  for (let i = 0; i < 4; i++) p.panel([-82, 185, -160 + i * 12], 9, 7, 6, liner);
  return p.finish('lamp-housing');
}

function receiverModule() {
  const p = new Part();
  for (const side of [-1, 1]) {
    p.shell(
      [side * 40, 0, -66],
      [
        [155, 14, 21, gasket],
        [175, 23, 23, copper, side * 4],
        [190, 20, 21, enamel, side * 16],
        [221, 11, 16, liner, side * 35],
        [237, 9, 14, orange, side * 40],
        [246, 6, 11, lip, side * 41],
      ],
      8,
      true,
      true,
    );
    // Copper winding between the forward stays and the original fork.
    for (let i = 0; i < 6; i++) {
      const length = 23 + i * 4;
      p.panel([side * (39 + length / 2), 202 + i * 8, -65], length, 4, 9, i === 5 ? aqua : orange);
    }
    p.panel([side * 56, 148, -37], 16, 46, 18, gasket);
    for (let i = 0; i < 3; i++) p.panel([side * 56, 135 + i * 12, -26], 10, 6, 5, aqua);
  }
  return p.finish('receiver-winding');
}

function reserveModule() {
  const p = new Part();
  p.panel([-75, 103, -85], 39, 38, 87, liner);
  p.shell(
    [-96, 103, 0],
    [
      [-158, 12, 12, liner],
      [-151, 21, 21, orange],
      [-141, 24, 24, copper],
      [-136, 24, 24, gasket],
      [-124, 24, 24, enamel],
      [-68, 23, 23, 0x36b4b6],
      [-54, 24, 24, enamel],
      [-48, 24, 24, liner],
      [-39, 22, 22, orange],
      [-31, 17, 17, lip],
      [-27, 17, 17, glass],
    ],
    12,
  );
  for (const z of [-120, -78]) p.panel([-119, 103, z], 6, 16, 6, liner);
  // A fixed double mark on the end cap denotes capacity, never current air.
  for (const dx of [-5, 5]) p.panel([-96 + dx, 103, -25], 5, 18, 4, aqua);
  return p.finish('reserve-cell');
}

export function fieldFittings() {
  return encodeMesh('field-fittings', [lampModule(), receiverModule(), reserveModule()], 'joint');
}
