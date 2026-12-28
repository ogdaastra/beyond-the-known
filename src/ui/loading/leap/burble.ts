import eyes from '../../burble/eyes.svg?raw';
import head from '../../burble/head.svg?raw';
import plumes from '../../burble/plumes.svg?raw';
import { CORAL, CREAM, TEAL, line, round, soft, solid, type Paint, type Point } from './ink';
import { HOP, type Swim } from './swim';

/** The drawings of the head are 860 by 840, with the middle of the face near 0, 0. */
const BOX = [-430, -560, 860, 840] as const;
/** Metres for each unit of those. The head comes out as large as the rest of it, as it should. */
const UNIT = 0.0055;
/** The back from the neck to the tail: metres between two joints, and how thick it is at each. */
const JOINT = 0.42;
const HALF = [0.6, 0.78, 0.82, 0.74, 0.58, 0.42, 0.28, 0.2, 0.15] as const;
/** How quickly each joint follows the one before it. */
const FOLLOWS = 21;
/** Metres from the middle of it all to the neck. */
const NECK = 0.55;
const EYES = [
  [-187, 54],
  [148, 54],
] as const;

export type Mood = 'plain' | 'glad' | 'dazed';

async function drawn(svg: string, scale: number): Promise<HTMLCanvasElement> {
  const image = new Image();
  // Firefox draws nothing without a size of its own.
  const sized = svg.replace('<svg ', `<svg width="${String(BOX[2])}" height="${String(BOX[3])}" `);
  image.src = 'data:image/svg+xml,' + encodeURIComponent(sized);
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(BOX[2] * scale);
  canvas.height = Math.ceil(BOX[3] * scale);
  canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Burble from the side, with its face towards whoever is looking. */
export class Burble {
  /** Where each joint points. The first one is told, and the others follow. */
  private readonly back = HALF.map(() => 0);
  /** The leaves on its head, how far they are blown back and how fast that changes. */
  private blown = 0;
  private sway = 0;
  private blink = 2;
  private beat = 0;

  private constructor(
    private readonly parts: Record<'head' | 'eyes' | 'plumes', HTMLCanvasElement>,
  ) {}

  /** `metre` is how many dots of the screen go to a metre, at most. */
  static async load(metre: number): Promise<Burble> {
    const scale = Math.min(1.4, UNIT * metre);
    const [a, b, c] = await Promise.all([head, eyes, plumes].map((svg) => drawn(svg, scale)));
    if (!a || !b || !c) throw new Error('Burble has lost its head');
    return new Burble({ head: a, eyes: b, plumes: c });
  }

  move(dt: number, swim: Swim, hold: boolean): void {
    this.beat += dt * (swim.under ? (hold ? 15 : 11) + swim.row : 5);
    let before = -swim.angle;
    this.back.forEach((angle, i) => {
      const next = i ? angle + (before - angle) * (1 - Math.exp(-FOLLOWS * dt)) : before;
      this.back[i] = next;
      before = next;
    });
    const wind = -0.1 - 0.012 * swim.vx + 0.016 * swim.vy;
    this.sway += ((wind - this.blown) * 130 - 9 * this.sway) * dt;
    this.blown += this.sway * dt;
    this.blink -= dt;
    if (this.blink < -0.13) this.blink = 1.6 + 3.4 * Math.random();
  }

  draw(g: Paint, swim: Swim, mood: Mood, time: number): void {
    const facing = -swim.angle;
    g.save();
    g.translate(swim.x, -swim.y);
    // It squeezes together as it hits the water, and is drawn out as it leaves it.
    const hit = Math.max(0, 1 - swim.since / 0.22) * (swim.under ? -0.16 : 0.12);
    const way = -swim.way;
    g.rotate(way);
    g.scale(1 + hit, 1 - hit);
    g.rotate(-way);
    const neck: Point = [NECK * Math.cos(facing), NECK * Math.sin(facing)];
    const joints: Point[] = [neck];
    const wag = swim.under ? 0.17 : 0.1;
    this.back.slice(1).forEach((angle, i) => {
      const [x, y] = joints[i] ?? neck;
      const bent = angle + Math.sin(this.beat - 0.75 * i) * wag * (i / 4);
      joints.push([x - JOINT * Math.cos(bent), y - JOINT * Math.sin(bent)]);
    });
    this.paddle(g, joints, true, swim);
    this.fluke(g, joints);
    this.body(g, joints);
    this.paddle(g, joints, false, swim);
    this.face(g, swim, facing, mood, time);
    g.restore();
  }

  private body(g: Paint, joints: readonly Point[]): void {
    /** So far off the middle of the back: 1 is the back itself, and -1 the belly. */
    const edge = (i: number, out: number, along = 0): [number, number] => {
      const [a, b] = [joints[Math.max(0, i - 1)] ?? [0, 0], joints[Math.min(8, i + 1)] ?? [0, 0]];
      const [dx, dy] = [a[0] - b[0], a[1] - b[1]];
      const length = Math.hypot(dx, dy) || 1;
      const [x, y] = joints[i] ?? [0, 0];
      const off = out * (HALF[i] ?? 0);
      return [
        x + (dy / length) * off + (dx / length) * along,
        y - (dx / length) * off + (dy / length) * along,
      ];
    };
    const all = joints.map((_, i) => i);
    const shape = soft([
      edge(0, 0, 0.45),
      ...all.map((i) => edge(i, 1)),
      edge(8, 0, -0.1),
      ...all.toReversed().map((i) => edge(i, -1)),
    ]);
    solid(g, shape, TEAL.flat, TEAL.dark, [-0.03, -0.12], () => {
      const inner = [0.5, 0.05, -0.12, -0.18, -0.3, -0.5, -0.95];
      const belly = (down: number) =>
        soft([
          ...inner.map((out, i) => edge(i, out - down)),
          ...inner.map((_, i) => edge(i, -1.6)).toReversed(),
        ]);
      g.fillStyle = CREAM.flat;
      g.fill(belly(0));
      g.fillStyle = CREAM.dark;
      g.fill(belly(0.52));
      g.fillStyle = CORAL.light;
      for (const [i, out, size] of [
        [3, 0.52, 0.06],
        [4, 0.42, 0.085],
        [5, 0.5, 0.07],
        [6, 0.35, 0.05],
      ] as const)
        g.fill(round(...edge(i, out), size));
    });
  }

  private fluke(g: Paint, joints: readonly Point[]): void {
    const [end, before] = [joints[8] ?? [0, 0], joints[7] ?? [0, 0]];
    g.save();
    g.translate(end[0], end[1]);
    g.rotate(Math.atan2(end[1] - before[1], end[0] - before[0]) + 0.45 * Math.sin(this.beat - 6));
    const leaf = (size: number, from = 0) =>
      soft([
        [from, 0],
        [from + 0.45 * size, -0.44 * size],
        [from + 1.0 * size, -0.52 * size],
        [from + 1.42 * size, -0.1 * size],
        [from + 1.2 * size, 0.42 * size],
        [from + 0.55 * size, 0.44 * size],
      ]);
    solid(g, leaf(1), CORAL.flat, CORAL.dark, [-0.03, -0.07], () => {
      g.fillStyle = TEAL.flat;
      g.fill(leaf(0.68, 0.16));
      line(
        g,
        [
          [0.1, 0],
          [0.55, -0.03],
          [0.95, -0.02],
        ],
        0.05,
      );
    });
    g.restore();
  }

  private paddle(g: Paint, joints: readonly Point[], far: boolean, swim: Swim): void {
    const [x, y] = joints[1] ?? [0, 0];
    const facing = this.back[1] ?? 0;
    g.save();
    g.translate(x, y);
    g.rotate(facing);
    g.translate(far ? 0.5 : 0.12, far ? 0.3 : 0.42);
    // Under water they lie back, and in the air they are held out.
    const flap = Math.sin(this.beat * (swim.under ? 0.5 : 2.6) + (far ? 0.8 : 0));
    g.rotate((swim.under ? 2.35 : 1.45) + (far ? -0.35 : 0) + (swim.under ? 0.22 : 0.45) * flap);
    const shape = soft([
      [-0.16, 0],
      [0.1, -0.27],
      [0.62, -0.3],
      [1.0, -0.12],
      [1.04, 0.14],
      [0.68, 0.27],
      [0.12, 0.24],
    ]);
    if (far) solid(g, shape, TEAL.dark, TEAL.dark);
    else solid(g, shape, TEAL.flat, TEAL.dark, [0, -0.07]);
    g.restore();
  }

  private face(g: Paint, swim: Swim, facing: number, mood: Mood, time: number): void {
    g.save();
    const reach = NECK + 0.62;
    g.translate(reach * Math.cos(facing), reach * Math.sin(facing));
    // It looks at you, so its head only goes half way with it, except in a somersault.
    g.rotate(facing - 0.55 * Math.sin(facing) + 0.05 * Math.sin(this.beat * 0.5));
    g.scale(UNIT, UNIT);
    g.translate(0, -28);
    const { parts } = this;
    const [left, top, wide, high] = BOX;
    for (const side of [0, 1]) {
      const image = parts.plumes;
      const half = image.width / 2;
      const at = left + (wide / 2) * side;
      const pivot = [at + (wide / 2) * (side ? 0.35 : 0.65), top + high * 0.49] as const;
      const flick =
        0.09 * Math.max(0, Math.sin(time * 9)) * Number(Math.sin(time * 0.9 + side) > 0.93);
      g.save();
      g.translate(...pivot);
      g.rotate(this.blown * (side ? 1.15 : 0.9) + (side ? flick : -flick));
      g.translate(-pivot[0], -pivot[1]);
      g.drawImage(image, half * side, 0, half, image.height, at, top, wide / 2, high);
      g.restore();
    }
    g.drawImage(parts.head, left, top, wide, high);
    if (mood === 'plain') {
      const shut = this.blink < 0 ? 0.07 : 1;
      g.translate(0, 53);
      g.scale(1, shut);
      g.translate(0, -53);
      // It looks where it goes.
      const look = Math.max(-1, Math.min(1, -swim.vy / 14));
      g.drawImage(parts.eyes, left + 5, top + 6 * look, wide, high);
    } else {
      g.rotate(-0.07);
      for (const [x, y] of EYES)
        if (mood === 'glad')
          line(
            g,
            [-62, -48, -28, 0, 28, 48, 62].map((u) => [
              x + 8 + u,
              y + 26 - 52 * Math.sqrt(1 - (u / 63) ** 2),
            ]),
            17,
          );
        else
          for (const turn of [-1, 1])
            line(
              g,
              [
                [x - 40, y - 36 * turn],
                [x, y],
                [x + 40, y + 36 * turn],
              ],
              17,
            );
    }
    g.restore();
  }
}

/** What its face says just now. */
export const moodOf = (swim: Swim, glad: number): Mood =>
  swim.dazed > 0
    ? 'dazed'
    : glad > 0 || (!swim.under && swim.peak > 2 * HOP && Math.abs(swim.vy) < 4)
      ? 'glad'
      : 'plain';
