import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { encodeMesh } from './model';
import { lampModule, reserveModule, scanner } from './scanner';

// Millimetres around the tool grip and eye pivots. The camera faces −Z.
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

function receiver() {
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
  // Open tuning fork and a round instrument.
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
  return p.finish('held-receiver');
}

export function fieldKitModel() {
  return encodeMesh('field-kit', [scanner(), receiver()], 'joint');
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

export function fieldFittings() {
  return encodeMesh('field-fittings', [lampModule(), receiverModule(), reserveModule()], 'joint');
}
