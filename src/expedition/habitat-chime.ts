import {
  CatmullRomCurve3,
  LatheGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  type BufferGeometry,
} from 'three';
import type { Vec3 } from '../contracts';
import { DISC, HOOP, PIPE, pipes } from './chime-swing';
import { Forge } from './forge';
import type { Parts } from './habitat-models';

const { cos, PI, sin } = Math;
const [navy, steel, cream, orange] = [0x36424d, 0x7d8a92, 0xe9e3d0, 0xe8703a] as const;
const [cord, brass, dull] = [0x2a3036, 0xb98a3e, 0xb4c0c2] as const;

/** A bar bent through these points, as thick as a finger or as a wrist. */
function bent(f: Forge, tint: number, through: readonly Vec3[], thick: number, steps = 24): void {
  const line = new CatmullRomCurve3(through.map((point) => new Vector3(...point)));
  f.part(new TubeGeometry(line, steps, thick, 12), tint, { grain: 0 });
}

/** Something turned on a lathe, from its foot to its top: how far out, and how high. */
function turned(f: Forge, tint: number, outline: readonly (readonly [number, number])[]): void {
  const points = outline.map(([out, up]) => new Vector2(out, up));
  f.part(new LatheGeometry(points, 28), tint, { grain: 0 });
}

const [hx, hy, hz] = HOOP.at;
/** How high the crook goes over the hoop, and where it is bent back down to its hook. */
const CROWN = hy + 0.44;

/** A crook on a heavy foot, and the hoop that hangs from it. The pipes are drawn apart, as they swing. */
export function chime(): Parts {
  const f = new Forge();
  turned(f, navy, [
    [0.4, 0],
    [0.41, 0.05],
    [0.37, 0.12],
    [0.16, 0.17],
    [0.07, 0.24],
    [0.055, 0.3],
    [0, 0.3],
  ]);
  for (let i = 0; i < 4; i++) {
    const turn = ((i + 0.5) * PI) / 2;
    f.tube(steel, 0.024, 0.024, 0.03, 12, {
      at: [cos(turn) * 0.29, 0.147, sin(turn) * 0.29],
      grain: 0,
    });
  }
  const post = -0.16;
  bent(
    f,
    navy,
    [
      [0, 0.2, 0],
      [post * 0.35, 0.42, 0],
      [post * 0.8, 0.8, 0],
      [post, 1.25, 0],
    ],
    0.034,
  );
  bent(
    f,
    cream,
    [
      [post, 1.2, 0],
      [post, 1.75, 0],
      [post + 0.015, 2.2, 0],
      [post + 0.12, CROWN - 0.05, 0],
      [hx - 0.13, CROWN, 0],
      [hx - 0.015, CROWN - 0.07, 0],
      [hx + 0.03, CROWN - 0.16, 0],
      [hx, CROWN - 0.2, 0],
      [hx - 0.035, CROWN - 0.17, 0],
    ],
    0.026,
    48,
  );
  // The clamp that joins the two bars, and tape where a hand takes hold of it.
  f.tube(orange, 0.046, 0.046, 0.16, 20, { at: [post, 1.22, 0], grain: 0 });
  for (const up of [1.17, 1.27])
    f.tube(steel, 0.011, 0.011, 0.12, 10, { at: [post, up, 0], turn: [PI / 2, 0, 0], grain: 0 });
  f.hoop(brass, HOOP.out, 0.013, 40, { at: [hx, hy, hz], turn: [PI / 2, 0, 0], grain: 0 });
  const knot: Vec3 = [hx, CROWN - 0.215, 0];
  f.part(
    new TubeGeometry(
      new CatmullRomCurve3([new Vector3(...knot), new Vector3(hx, knot[1] + 0.03, 0)]),
      2,
      0.012,
      10,
    ),
    orange,
    { grain: 0 },
  );
  for (let i = 0; i < 3; i++) {
    const turn = (i * PI * 2) / 3 + 0.9;
    bent(f, cord, [knot, [hx + cos(turn) * HOOP.out, hy, sin(turn) * HOOP.out]], 0.0045, 2);
  }
  return { hull: f.buildSmooth(0.2, 0.7, 10) };
}

/** Metres of cord between the hoop and a pipe. */
const CORD = 0.1;

/** One of the pipes, hanging from the hoop, which is at the origin. Each is a little less worn than the last. */
export function chimePipe(index: number): BufferGeometry {
  const f = new Forge(0);
  const long = pipes[index]?.long ?? 0.8;
  for (const side of [-1, 1])
    bent(
      f,
      cord,
      [
        [0, 0, 0],
        [side * PIPE * 0.9, -CORD - 0.03, 0],
      ],
      0.0035,
      2,
    );
  const [top, foot] = [-CORD, -CORD - long];
  const wall = PIPE * 0.78;
  // Open at the foot, with a rolled lip at both ends.
  turned(f, index === 2 ? brass : dull, [
    [wall, foot + 0.07],
    [wall, foot + 0.004],
    [PIPE * 0.92, foot],
    [PIPE, foot + 0.006],
    [PIPE, top - 0.012],
  ]);
  turned(f, [orange, navy, cream, orange, navy][index] ?? orange, [
    [PIPE, top - 0.012],
    [PIPE * 1.16, top - 0.013],
    [PIPE * 1.16, top - 0.004],
    [PIPE * 0.9, top],
    [0, top],
  ]);
  // Not the same pipe five times: the tape that somebody marked them with.
  const mark = top - long * (0.2 + 0.06 * index);
  turned(f, cream, [
    [PIPE, mark],
    [PIPE * 1.05, mark + 0.001],
    [PIPE * 1.05, mark + 0.021],
    [PIPE, mark + 0.022],
  ]);
  return f.buildSmooth(0, 0.7, 10);
}

/** What knocks on them, on its cord, and the sail under it that the water takes hold of. */
export function chimeDisc(): BufferGeometry {
  const f = new Forge(0);
  const foot = -1.28;
  bent(
    f,
    cord,
    [
      [0, 0.02, 0],
      [0, foot + 0.1, 0],
    ],
    0.0045,
    2,
  );
  const { down, half } = DISC;
  turned(f, 0x8a5a34, [
    [0, -down - 0.016],
    [half * 0.9, -down - 0.016],
    [half, -down - 0.008],
    [half, -down + 0.008],
    [half * 0.9, -down + 0.016],
    [0, -down + 0.016],
  ]);
  // A fin cut out of plate: straight at the back, bowed at the front.
  const outline = Array.from({ length: 17 }, (_, i): readonly [number, number] => {
    const t = i / 16;
    return [0.085 * sin(PI * t ** 0.8) + 0.012, foot + 0.26 * (0.5 - t)];
  });
  const thick = 0.005;
  for (const side of [-1, 1] as const)
    for (let i = 0; i + 1 < outline.length; i++) {
      const [[a, up] = [0, 0], [b, low] = [0, 0]] = [outline[i], outline[i + 1]];
      const z = side * thick;
      const face: readonly Vec3[] = [
        [-a, up, z],
        [-b, low, z],
        [b, low, z],
        [a, up, z],
      ];
      const [p, q, r, s] = (side > 0 ? face : [...face].reverse()) as [Vec3, Vec3, Vec3, Vec3];
      f.quad(p, q, r, s, [orange]);
      for (const edge of [-1, 1] as const) {
        const rim: readonly Vec3[] = [
          [edge * a, up, thick],
          [edge * a, up, -thick],
          [edge * b, low, -thick],
          [edge * b, low, thick],
        ];
        const [e, g, h, k] = (edge * side > 0 ? rim : [...rim].reverse()) as [
          Vec3,
          Vec3,
          Vec3,
          Vec3,
        ];
        if (side > 0) f.quad(e, g, h, k, [0xb5512a]);
      }
    }
  return f.buildSmooth(0, 0.7, 10);
}
