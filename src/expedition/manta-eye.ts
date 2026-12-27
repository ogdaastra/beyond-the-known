import {
  Euler,
  Group,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  type BufferGeometry,
  type Material,
} from 'three';
import { Forge } from './forge';

type Triple = readonly [number, number, number];

/** Where the eye turns, in the hull's own frame: on the chin, clear of the sand under the skids. */
export const EYE: Triple = [0, -0.6, -1.56];
/** Metres from there to its lens, straight ahead. */
export const LENS = 0.15;

const ivory = 0xe7dec3;
const pale = 0xf3ecd8;
const accent = 0xf47736;
const slate = 0x39505c;
const seal = 0x17222d;
const steel = 0x8b9aa2;
const glow = 0x7dffe4;

/** Radians that it turns to each side, down and up. Further up there is only the hull. */
const [ROUND, DOWN, UP] = [2.2, -1.35, 0.5];
/** Which way it hangs while nobody looks through it. */
const REST = -0.4;
/** How fast it follows the look. */
const HEED = 9;

/** The two arms of the scanner that is held in a hand, larger: how the bow runs, from tip to tip. */
const bow = (t: number): { readonly at: Triple; readonly out: Triple; readonly thick: number } => {
  const [r, arm] = [0.165, 0.14];
  const long = Math.PI * r + 2 * arm;
  const run = t * long;
  const thick = 0.62 + 0.38 * Math.sin(Math.PI * t) ** 0.6;
  if (run < arm) return { at: [-r, 0, run - arm], out: [-1, 0, 0], thick };
  if (run > long - arm) return { at: [r, 0, long - arm - run], out: [1, 0, 0], thick };
  const a = (run - arm) / r;
  return {
    at: [-r * Math.cos(a), 0, r * Math.sin(a)],
    out: [-Math.cos(a), 0, Math.sin(a)],
    thick,
  };
};
/** An oval drawn along the bow, moved outwards by `off`. Its ends are closed. */
function along(
  f: Forge,
  [from, to]: readonly [number, number],
  [wide, high]: readonly [number, number],
  off: number,
  paint: (t: number, turn: number) => number,
): void {
  const [rows, sides] = [42, 14];
  const point = (row: number, side: number): Triple => {
    const t = from + ((to - from) * row) / rows;
    const { at, out, thick } = bow(t);
    // It is drawn in over the last of each end, so that the tips are round.
    const end = Math.min(row, rows - row) / 4;
    const shut = end >= 1 ? 1 : Math.sqrt(Math.max(0, 1 - (1 - end) ** 2));
    const a = (side / sides) * Math.PI * 2;
    const x = off + Math.cos(a) * wide * thick * shut;
    return [at[0] + out[0] * x, Math.sin(a) * high * thick * shut, at[2] + out[2] * x];
  };
  for (let row = 0; row < rows; row++)
    for (let side = 0; side < sides; side++) {
      const tint = paint((row + 0.5) / rows, ((side + 0.5) / sides) * Math.PI * 2);
      f.quad(
        point(row, side),
        point(row, side + 1),
        point(row + 1, side + 1),
        point(row + 1, side),
        [tint],
      );
    }
}

/** What it is made of: what is bolted to the chin, what turns round, what tilts, and its lights. */
export const eyeParts = {
  mount(): Forge {
    const f = new Forge(0);
    f.tube(seal, 0.21, 0.185, 0.15, 28, { at: [0, 0.155, 0] });
    f.hoop(accent, 0.188, 0.014, 32, { at: [0, 0.092, 0], turn: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const at: Triple = [0.196 * Math.cos(a), 0.125, 0.196 * Math.sin(a)];
      f.tube(steel, 0.012, 0.012, 0.016, 6, { at, turn: [0, -a, -Math.PI / 2] });
    }
    return f;
  },
  yoke(): Forge {
    const f = new Forge(0);
    f.tube(slate, 0.15, 0.13, 0.05, 24, { at: [0, 0.066, 0] });
    along(f, [0, 1], [0.034, 0.05], 0, (t, turn) =>
      Math.min(t, 1 - t) < 0.1 ? accent : Math.sin(turn) > 0.2 ? pale : ivory,
    );
    // Pins that the eye tilts on.
    for (const side of [-1, 1])
      f.tube(steel, 0.02, 0.02, 0.07, 12, {
        at: [side * 0.12, 0, 0],
        turn: [0, 0, Math.PI / 2],
      });
    return f;
  },
  ball(): Forge {
    const f = new Forge(0);
    f.rock(seal, 0.1, {}, 4);
    f.tube(ivory, 0.082, 0.099, 0.05, 24, { at: [0, 0, 0.05], turn: [Math.PI / 2, 0, 0] });
    f.tube(slate, 0.066, 0.084, 0.07, 24, { at: [0, 0, -0.095], turn: [-Math.PI / 2, 0, 0] });
    f.hoop(steel, 0.064, 0.008, 28, { at: [0, 0, -0.13] });
    return f;
  },
  /** A light inside each arm, as on the one that is held in a hand. */
  rail(): Forge {
    const f = new Forge(0);
    along(f, [0.02, 0.17], [0.008, 0.012], -0.032, () => glow);
    along(f, [0.83, 0.98], [0.008, 0.012], -0.032, () => glow);
    return f;
  },
  lens(): Forge {
    return new Forge(0).rock(glow, 0.058, { at: [0, 0, -0.118], scale: [1, 1, 0.55] }, 3);
  },
};
type Part = keyof typeof eyeParts;

/** The shape of it, for every hull that has one. It is made when the first of them does. */
export class EyeShape {
  private readonly made = new Map<Part, BufferGeometry>();
  of(part: Part): BufferGeometry {
    let shape = this.made.get(part);
    // Its smallest parts are a few millimetres across.
    if (!shape) this.made.set(part, (shape = eyeParts[part]().buildSmooth(0, 0.7, 12)));
    return shape;
  }
  dispose(): void {
    for (const shape of this.made.values()) shape.dispose();
    this.made.clear();
  }
}

export interface EyeFrame {
  /** Which way its pilot looks, in the world, or null while nobody does. */
  readonly look: Quaternion | null;
  /** How far a scan has got, from 0 to 1. */
  readonly reading: number;
}

/** The scanner under the nose of one hull. It turns to whatever the pilot looks at. */
export class MantaEye {
  private readonly root = new Group();
  private readonly yoke = new Group();
  private readonly ball = new Group();
  private readonly light = new MeshBasicMaterial({ vertexColors: true, fog: false });
  private fitted = false;
  private readonly turn = new Quaternion();
  private readonly angles = new Euler(0, 0, 0, 'YXZ');

  constructor(
    private readonly hull: Group,
    private readonly paint: Material,
    private readonly shape: EyeShape,
  ) {
    this.root.name = 'manta-eye';
    this.root.position.set(...EYE);
    this.root.visible = false;
    this.yoke.add(this.ball);
    this.root.add(this.yoke);
    this.ball.rotation.x = REST;
    hull.add(this.root);
  }

  update(dt: number, lit: boolean, frame: EyeFrame | null): void {
    this.root.visible = !!frame;
    if (!frame) return;
    if (!this.fitted) {
      this.fitted = true;
      const { shape, paint, light } = this;
      this.root.add(new Mesh(shape.of('mount'), paint));
      this.yoke.add(new Mesh(shape.of('yoke'), paint), new Mesh(shape.of('rail'), light));
      this.ball.add(new Mesh(shape.of('ball'), paint), new Mesh(shape.of('lens'), light));
    }
    const { look, reading } = frame;
    let [round, tilt] = [0, REST];
    if (look) {
      this.turn.copy(this.hull.quaternion).invert().multiply(look);
      const { x, y } = this.angles.setFromQuaternion(this.turn);
      round = Math.max(-ROUND, Math.min(ROUND, y));
      tilt = Math.max(DOWN, Math.min(UP, x));
    }
    const ease = 1 - Math.exp(-HEED * dt);
    this.yoke.rotation.y += (round - this.yoke.rotation.y) * ease;
    this.ball.rotation.x += (tilt - this.ball.rotation.x) * ease;
    this.light.color.setScalar(!lit ? 0.12 : reading > 0 ? 1.5 : 0.55);
  }

  dispose(): void {
    this.root.removeFromParent();
    this.light.dispose();
  }
}
