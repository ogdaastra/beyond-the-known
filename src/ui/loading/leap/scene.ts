import { moodOf, type Burble } from './burble';
import {
  CORAL,
  CREAM,
  INK,
  LINE,
  ORANGE,
  TEAL,
  chance,
  line,
  mix,
  round,
  soft,
  solid,
  type Paint,
  type Point,
} from './ink';
import { HOP, waveAt, type Happening, type Swim, type Thing } from './swim';

/** The sky from the top down to the sea, and the water from the surface down, as the sun comes up. */
const DAY = [
  {
    at: 0,
    sky: ['#0c2130', '#112f40', '#184354', '#275a66'],
    sea: ['#1c5a69', '#174d5c', '#124150', '#0d3441'],
    cloud: ['#2c5a69', '#214a59'],
    sun: '#efd6b3',
  },
  {
    at: 0.4,
    sky: ['#1d4860', '#3b6c7e', '#8d9f97', '#efb98f'],
    sea: ['#2f7a86', '#276a77', '#1f5a68', '#184a58'],
    cloud: ['#d9a48c', '#a98583'],
    sun: '#fdf2dc',
  },
  {
    at: 0.75,
    sky: ['#3d859c', '#68aab2', '#a9cfc4', '#f3dbb2'],
    sea: ['#43a0a7', '#368d97', '#2a7885', '#206372'],
    cloud: ['#fbeed8', '#e3cdb2'],
    sun: '#fdf2dc',
  },
  {
    at: 1,
    sky: ['#4a9db6', '#74bbc5', '#a5d6d4', '#d5ebdc'],
    sea: ['#55b7b8', '#43a4aa', '#328d97', '#267784'],
    cloud: ['#fdf6e6', '#cfe0d6'],
    sun: '#fff8e4',
  },
] as const;

/** Metres of height that are always in view, and of width. */
const [HIGH, WIDE] = [19.5, 17];
/** Where the water is on the screen, from the top. */
const WATER = 0.53;
/** Where Burble is, from the left. */
const LEFT = 0.3;
/** Metres kept free over its head. */
const OVER = 3.1;
/** Metres down to the sand. */
const SAND = 10.3;

interface Drop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  readonly size: number;
  age: number;
}
interface Word {
  readonly text: string;
  readonly big: boolean;
  x: number;
  readonly y: number;
  age: number;
}

const between = (at: number, from: number, to: number) =>
  Math.max(0, Math.min(1, (at - from) / (to - from)));
const smooth = (share: number) => share * share * (3 - 2 * share);

export class Scene {
  /** How far the game has loaded, as the sky shows it. */
  private dawn = 0;
  private scale = 0;
  private lift = 0;
  private drops: Drop[] = [];
  private rings: { readonly x: number; age: number; readonly size: number }[] = [];
  private trail: { readonly x: number; readonly y: number; age: number; readonly size: number }[] =
    [];
  private words: Word[] = [];
  private glad = 0;
  private time = 0;
  private hue = this.colours();
  private wake = 0;

  constructor(
    private readonly g: Paint,
    private readonly burble: Burble,
    private readonly swim: Swim,
    private readonly calm: boolean,
  ) {}

  /** Dots for each metre in a picture of that size, before anything is drawn from further away. */
  static metre(width: number, height: number): number {
    return Math.min(height / HIGH, width / WIDE);
  }

  tell(one: Happening, played: boolean): void {
    const { swim } = this;
    if (one.kind === 'out') this.splash(0.55 * swim.vy, swim.x);
    else if (one.kind === 'in') {
      const { landing, height, turns } = one.leap;
      this.splash(landing === 'flop' ? 17 : 0.75 * one.speed, swim.x, landing === 'flop');
      if (landing === 'flop') this.say('Belly flop', true);
      else if (played && turns && height > HOP)
        this.say(
          ['Somersault', 'Double somersault', 'Triple somersault'][turns - 1] ??
            `${String(turns)} somersaults`,
          true,
        );
      if (turns && landing !== 'flop') this.glad = 1;
    } else if (one.kind === 'top') {
      const best = one.height > swim.best;
      if (played) this.say(`${best ? 'New best ' : ''}${one.height.toFixed(1)} m`, best, -1.9);
    } else if (one.kind === 'bell' || one.kind === 'balloon') this.glad = 0.7;
  }

  private say(text: string, big: boolean, up = -1.6): void {
    this.words.push({
      text,
      big,
      x: this.swim.x + 0.8,
      y: -Math.max(0.8, this.swim.y) + up,
      age: 0,
    });
  }

  private splash(power: number, x: number, flat = false): void {
    const count = Math.min(26, Math.round(5 + 1.2 * power));
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? 1 : -1;
      const out = Math.random();
      this.drops.push({
        x: x + side * (0.2 + 0.9 * Math.random()),
        y: -0.1,
        vx: side * (flat ? 3 + 7 * out : 1 + 3.6 * out) + 0.22 * this.swim.vx,
        vy: -(0.35 + 0.75 * Math.random()) * power * (flat ? 0.55 : 0.8),
        size: 0.05 + 0.15 * Math.random() ** 2 * Math.min(1.4, power / 9),
        age: 0,
      });
    }
    this.rings.push({ x, age: 0, size: Math.min(1.5, power / 9) });
  }

  private colours() {
    const from = DAY.findLast(({ at }) => at <= this.dawn) ?? DAY[0];
    const to = DAY.find(({ at }) => at > this.dawn) ?? DAY[3];
    const share = from === to ? 0 : (this.dawn - from.at) / (to.at - from.at);
    const all = (a: readonly string[], b: readonly string[]) =>
      a.map((colour, i) => mix(colour, b[i] ?? colour, share));
    return {
      sky: all(from.sky, to.sky),
      sea: all(from.sea, to.sea),
      cloud: all(from.cloud, to.cloud),
      sun: mix(from.sun, to.sun, share),
    };
  }

  move(dt: number, loaded: number, hold: boolean): void {
    this.time += dt;
    const { swim } = this;
    if (Math.abs(loaded - this.dawn) > 0.0005) {
      this.dawn += (loaded - this.dawn) * Math.min(1, 1.6 * dt);
      this.hue = this.colours();
    }
    this.glad = Math.max(0, this.glad - dt);
    this.burble.move(dt, swim, hold);
    for (const drop of this.drops) {
      drop.vy += 21 * dt;
      drop.x += drop.vx * dt;
      drop.y += drop.vy * dt;
      drop.age += dt;
    }
    this.drops = this.drops.filter(({ x, y }) => -y > waveAt(x, swim.time) - 0.25);
    for (const list of [this.rings, this.trail, this.words]) for (const one of list) one.age += dt;
    this.rings = this.rings.filter(({ age }) => age < 1.1);
    this.trail = this.trail.filter(({ age, y }) => age < 1.2 && y > 0.25);
    // They stay with it for a while, or nobody could read them.
    for (const word of this.words) word.x += 0.75 * swim.vx * dt;
    this.words = this.words.filter(({ age }) => age < 1.25);
    this.wake -= dt * Math.hypot(swim.vx, swim.vy);
    if (swim.under && this.wake < 0 && swim.y < -0.8) {
      this.wake = 1.3 - 0.12 * swim.row;
      const back = -swim.angle;
      this.trail.push({
        x: swim.x - 3 * Math.cos(back) + 0.4 * (Math.random() - 0.5),
        y: -swim.y - 3 * Math.sin(back) + 0.5 * (Math.random() - 0.5),
        age: 0,
        size: 0.1 + 0.13 * Math.random(),
      });
    }
  }

  draw(width: number, height: number, dt: number): void {
    const { g, swim, hue } = this;
    const near = Scene.metre(width, height);
    // Further away for a high leap, and back slowly.
    const top = Math.max(swim.y, swim.under ? 0 : swim.y + 0.2 * Math.max(0, swim.vy));
    const wanted = Math.min(near, (WATER * height) / (top + OVER));
    this.scale ||= near;
    this.scale += (wanted - this.scale) * Math.min(1, (wanted < this.scale ? 5 : 1.1) * dt);
    const deep = this.calm ? 0 : between(-swim.y, 5, 10);
    this.lift += (deep - this.lift) * Math.min(1, 3 * dt);
    const { scale } = this;
    const water = WATER * height - 1.6 * this.lift * scale;
    const left = swim.x - (LEFT * width) / scale;
    const right = left + width / scale;
    const down = (height - water) / scale;
    /** What is further away moves by more slowly. */
    const far = (slow: number) => {
      const x = left * slow;
      g.setTransform(scale, 0, 0, scale, -x * scale, water);
      return x;
    };

    this.sky(width, height, water, near);
    this.clouds(far(0.05), width / scale, 1.25, 7.6);
    this.clouds(far(0.12), width / scale, 0.8, 3.6);
    this.islands(far(0.16), width / scale);
    // The sea as far as one can see, a little lighter than what lies in front of it.
    const back = far(0.4);
    g.fillStyle = mix(hue.sea[0] ?? INK, hue.sky[3] ?? INK, 0.3);
    g.fill(this.waves(back, back + width / scale, -0.85, 0.16, 0.7, down));
    this.glitter(width, water, scale);
    const middle = far(0.7);
    g.fillStyle = mix(hue.sea[0] ?? INK, hue.sky[3] ?? INK, 0.13);
    g.fill(this.waves(middle, middle + width / scale, -0.36, 0.17, 0.9, down));

    far(1);
    if (swim.best >= HOP) this.best(left, right, near / scale);
    for (const thing of swim.things)
      if (thing.x > left - 3 && thing.x < right + 3 && thing.kind !== 'bubble')
        this[thing.kind](thing);
    this.under(left, right, down, far);
    far(1);
    for (const { x, y, age, size } of this.trail)
      this.bubble(x, y - 0.9 * age, size * (1 - 0.5 * age));
    for (const thing of swim.things)
      if (thing.kind === 'bubble' && thing.x > left - 1 && thing.x < right + 1) this.note(thing);
    this.burble.draw(g, swim, moodOf(swim, this.glad), this.time);
    if (swim.dazed) this.stars();
    this.surface(left, right);
    for (const drop of this.drops) this.drop(drop);
    this.speak(near / scale, 1.1 * (near / scale) - water / scale);
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  private sky(width: number, height: number, water: number, near: number): void {
    const { g, hue, dawn } = this;
    g.setTransform(1, 0, 0, 1, 0, 0);
    // Bands with a slow wave in their edges, like paper laid over paper.
    const edges = [0, 0.3, 0.58, 0.8];
    edges.forEach((edge, i) => {
      g.fillStyle = hue.sky[i] ?? INK;
      if (!i) g.fillRect(0, 0, width, height);
      else {
        g.beginPath();
        g.moveTo(0, water);
        for (let s = 0; s <= 1.001; s += 1 / 24)
          g.lineTo(
            s * width,
            water * edge + near * 0.38 * Math.sin(4.2 * s + 2.1 * i + 0.05 * this.time),
          );
        g.lineTo(width, water);
        g.fill();
      }
      if (i === 1) this.night(width, water, near);
    });
    const x = 0.72 * width;
    const y = water + near * 1.1 - smooth(Math.min(1, dawn * 1.02)) * water * 0.72;
    g.fillStyle = mix(hue.sky[3] ?? INK, hue.sun, 0.35);
    g.fill(round(x, y, near * 2.35));
    g.fillStyle = hue.sun;
    g.fill(round(x, y, near * 1.65));
  }

  private night(width: number, water: number, near: number): void {
    const { g, dawn } = this;
    const left = 1 - between(dawn, 0.05, 0.4);
    if (!left) return;
    g.fillStyle = CREAM.dark;
    for (let i = 0; i < 46; i++) {
      // One goes out after another.
      if (chance(i + 0.4) > left) continue;
      const size = near * (0.035 + 0.05 * chance(i + 0.7));
      const [x, y] = [chance(i) * width, chance(i + 0.2) * water * 0.72];
      g.beginPath();
      g.moveTo(x, y - 2 * size);
      g.lineTo(x + size * 0.6, y);
      g.lineTo(x, y + 2 * size);
      g.lineTo(x - size * 0.6, y);
      g.fill();
    }
  }

  private clouds(from: number, wide: number, size: number, height: number): void {
    const { g, hue } = this;
    const apart = 9.5 * size + 3;
    for (let i = Math.floor(from / apart) - 1; i * apart < from + wide + 6; i++) {
      const seed = i * 3.7 + size * 50;
      const x = (i + 0.6 * chance(seed)) * apart;
      const y = -height - 2.6 * size * chance(seed + 1);
      const k = size * (0.75 + 0.5 * chance(seed + 2));
      const path = new Path2D();
      const puffs = [
        [0, 0.42],
        [0.8, 0.72],
        [1.75, 0.95 - 0.25 * chance(seed + 3)],
        [2.7, 0.62],
        [3.4, 0.36],
      ] as const;
      path.moveTo(x - 0.42 * k, y);
      for (const [at, r] of puffs) path.arc(x + at * k, y - 0.12 * k, r * k, Math.PI, 0);
      path.lineTo(x + 3.76 * k, y);
      path.quadraticCurveTo(x + 1.7 * k, y + 0.14 * k, x - 0.42 * k, y);
      g.save();
      g.clip(path);
      g.fillStyle = hue.cloud[1] ?? INK;
      g.fill(path);
      g.translate(-0.1 * k, -0.24 * k);
      g.fillStyle = hue.cloud[0] ?? INK;
      g.fill(path);
      g.restore();
    }
  }

  private islands(from: number, wide: number): void {
    const { g, hue } = this;
    const colour = mix(hue.sea[2] ?? INK, hue.sky[2] ?? INK, 0.45);
    const lit = mix(colour, hue.sky[3] ?? INK, 0.25);
    const apart = 15;
    for (let i = Math.floor(from / apart) - 1; i * apart < from + wide + 6; i++) {
      const x = (i + 0.5 * chance(i + 0.3)) * apart;
      const k = 0.7 + 0.8 * chance(i + 0.6);
      const hill = new Path2D();
      hill.moveTo(x, 0);
      hill.bezierCurveTo(x + 0.6 * k, -0.4 * k, x + 1.2 * k, -2.2 * k, x + 2.1 * k, -2.1 * k);
      hill.bezierCurveTo(x + 3 * k, -2 * k, x + 2.9 * k, -1.1 * k, x + 3.7 * k, -1.15 * k);
      hill.bezierCurveTo(x + 4.6 * k, -1.2 * k, x + 4.7 * k, -0.2 * k, x + 5.6 * k, 0);
      g.fillStyle = colour;
      g.fill(hill);
      g.save();
      g.clip(hill);
      g.translate(0.5 * k, 0.32 * k);
      g.fillStyle = lit;
      g.fill(hill);
      g.restore();
    }
  }

  /** The sun on the water far away, as a few flat strokes. */
  private glitter(width: number, water: number, scale: number): void {
    const { g, hue, dawn } = this;
    const share = smooth(between(dawn, 0.12, 0.45));
    if (!share) return;
    g.setTransform(scale, 0, 0, scale, 0.72 * width, water);
    g.fillStyle = mix(hue.sea[0] ?? INK, hue.sun, 0.75);
    for (let i = 0; i < 4; i++) {
      const long = share * (1.7 - 0.36 * i + 0.3 * Math.sin(1.7 * this.time + 2 * i));
      const x = 0.35 * Math.sin(0.9 * this.time + 1.9 * i);
      g.fill(round(x, -0.72 + 0.17 * i, long, 0.045));
    }
  }

  private waves(from: number, to: number, y: number, high: number, often: number, down: number) {
    const path = new Path2D();
    path.moveTo(from, down);
    for (let x = from; x < to + 0.5; x += 0.5)
      path.lineTo(
        x,
        y +
          high * Math.sin(often * x + 0.8 * this.time) +
          0.4 * high * Math.sin(2.3 * often * x - this.time),
      );
    path.lineTo(to + 0.5, down);
    return path;
  }

  private under(left: number, right: number, down: number, far: (slow: number) => number): void {
    const { g, swim, hue } = this;
    const top = (deep: number, high: number, often: number) => {
      const path = new Path2D();
      path.moveTo(left, down + 1);
      for (let x = left; x < right + 0.4; x += 0.4)
        path.lineTo(
          x,
          deep
            ? deep + high * Math.sin(often * x + 0.35 * this.time + deep)
            : -waveAt(x, swim.time),
        );
      path.lineTo(right + 0.4, down + 1);
      return path;
    };
    g.fillStyle = hue.sea[0] ?? INK;
    g.fill(top(0, 0, 0));
    [2.6, 5.4, 8.2].forEach((deep, i) => {
      g.fillStyle = hue.sea[i + 1] ?? INK;
      g.fill(top(deep, 0.24, 0.42 - 0.07 * i));
    });
    const wide = right - left;
    this.shafts(far(0.8), wide);
    const sand = mix(hue.sea[3] ?? INK, CREAM.dark, 0.13);
    this.dunes(far(0.55), wide, SAND - 1.3, mix(hue.sea[3] ?? INK, INK, 0.18), down);
    this.weed(far(0.55), wide, SAND - 1.1, mix(hue.sea[3] ?? INK, INK, 0.32), 5.3, 1.1);
    this.dunes(far(1), wide, SAND, sand, down);
    this.weed(far(1), wide, SAND + 0.4, mix(TEAL.dark, hue.sea[2] ?? INK, 0.3), 8.9, 1.5);
  }

  /** The sun in the water, as slanted strips. */
  private shafts(from: number, wide: number): void {
    const { g, dawn } = this;
    const share = smooth(between(dawn, 0.3, 0.8));
    if (!share) return;
    const apart = 7.3;
    g.save();
    g.globalAlpha = 0.1 * share;
    g.fillStyle = CREAM.flat;
    g.beginPath();
    for (let i = Math.floor(from / apart) - 1; i * apart < from + wide + 6; i++) {
      const x = (i + 0.6 * chance(i + 5)) * apart + 0.3 * Math.sin(0.4 * this.time + i);
      const half = 0.35 + 0.8 * chance(i + 6);
      const deep = 4.5 + 3.5 * chance(i + 7);
      g.moveTo(x - half, 0.2);
      g.lineTo(x + half, 0.2);
      g.lineTo(x - 0.55 * deep, deep);
      g.closePath();
    }
    g.fill();
    g.restore();
  }

  private dunes(from: number, wide: number, deep: number, colour: string, down: number): void {
    if (down < deep - 1) return;
    const { g } = this;
    g.beginPath();
    g.moveTo(from, down + 1);
    for (let x = from; x < from + wide + 0.6; x += 0.6)
      g.lineTo(x, deep + 0.5 * Math.sin(0.31 * x) + 0.28 * Math.sin(0.83 * x + 1));
    g.lineTo(from + wide + 0.6, down + 1);
    g.fillStyle = colour;
    g.fill();
  }

  private weed(
    from: number,
    wide: number,
    deep: number,
    colour: string,
    apart: number,
    size: number,
  ): void {
    const { g } = this;
    g.fillStyle = colour;
    for (let i = Math.floor(from / apart); i * apart < from + wide + 2; i++) {
      const x = (i + 0.7 * chance(i + apart)) * apart;
      for (let k = 0; k < 4; k++) {
        const high = size * (1 + 1.3 * chance(i * 9 + k + apart));
        const foot = x + 0.36 * k;
        const lean = 0.35 * Math.sin(0.9 * this.time + 0.6 * k + i) + 0.15 * (k - 1.5);
        g.beginPath();
        g.moveTo(foot - 0.13, deep + 0.7);
        g.bezierCurveTo(
          foot - 0.3,
          deep - 0.4 * high,
          foot + lean,
          deep - 0.6 * high,
          foot + 1.6 * lean,
          deep - high,
        );
        g.bezierCurveTo(
          foot + lean + 0.3,
          deep - 0.55 * high,
          foot + 0.12,
          deep - 0.3 * high,
          foot + 0.16,
          deep + 0.7,
        );
        g.fill();
      }
    }
  }

  /** The line of the water in front of everything, and what a splash does to it. */
  private surface(left: number, right: number): void {
    const { g, swim, hue } = this;
    const foam = mix(hue.sea[0] ?? INK, CREAM.flat, 0.62);
    g.beginPath();
    for (let x = left - 0.4; x < right + 0.4; x += 0.35) g.lineTo(x, -waveAt(x, swim.time));
    g.strokeStyle = foam;
    g.lineWidth = 0.1;
    g.lineJoin = 'round';
    g.stroke();
    // Strokes of light just under it, here and there.
    for (let i = Math.floor(left / 3.1); i * 3.1 < right; i++) {
      const x = (i + 0.7 * chance(i)) * 3.1 + 0.3 * Math.sin(this.time + i);
      const long = 0.3 + 0.7 * chance(i + 0.5);
      const y = 0.34 + 0.35 * chance(i + 0.8);
      line(
        g,
        [
          [x, y - waveAt(x, swim.time)],
          [x + long, y - waveAt(x + long, swim.time)],
        ],
        0.07,
        mix(hue.sea[0] ?? INK, CREAM.flat, 0.3),
      );
    }
    for (const { x, age, size } of this.rings) {
      const out = size * (0.7 + 3.1 * Math.sqrt(age));
      const high = size * 0.9 * Math.exp(-3.5 * age) * Math.sin(Math.min(Math.PI, 9 * age));
      const y = -waveAt(x, swim.time);
      const thick = 0.24 * size * (1 - age / 1.1);
      if (thick <= 0) continue;
      const crown = soft([
        [x - out, y + 0.05],
        [x - 0.72 * out, y - high - thick],
        [x - 0.3 * out, y - 0.35 * high - thick * 0.7],
        [x + 0.3 * out, y - 0.35 * high - thick * 0.7],
        [x + 0.72 * out, y - high - thick],
        [x + out, y + 0.05],
        [x, y + thick * 0.8],
      ]);
      g.fillStyle = mix(foam, CREAM.flat, 0.5);
      g.fill(crown);
    }
  }

  /** A drop with its tail behind it. */
  private drop({ x, y, vx, vy, size }: Drop): void {
    const { g } = this;
    const long = 1.3 + Math.min(2.4, Math.hypot(vx, vy) / 5);
    g.save();
    g.translate(x, y);
    g.rotate(Math.atan2(vy, vx));
    const shape = new Path2D();
    shape.moveTo(-size * long, 0);
    shape.quadraticCurveTo(-0.4 * size, -size, 0, -size);
    shape.arc(0, 0, size, -Math.PI / 2, Math.PI / 2);
    shape.quadraticCurveTo(-0.4 * size, size, -size * long, 0);
    g.strokeStyle = INK;
    g.lineWidth = 0.09;
    g.lineJoin = 'round';
    g.stroke(shape);
    g.fillStyle = CREAM.flat;
    g.fill(shape);
    g.restore();
  }

  private bubble(x: number, y: number, size: number, pop = 0): void {
    if (size <= 0) return;
    const { g, hue } = this;
    g.strokeStyle = mix(hue.sea[0] ?? INK, CREAM.flat, 0.7 - 0.4 * pop);
    g.lineWidth = Math.max(0.045, 0.17 * size) * (1 - pop);
    g.stroke(round(x, y, size * (1 + 0.8 * pop)));
    if (!pop) {
      g.fillStyle = CREAM.flat;
      g.fill(round(x - 0.36 * size, y - 0.38 * size, 0.2 * size, 0.13 * size, -0.7));
    }
  }

  private note({ x, y, hit }: Thing): void {
    const bob = 0.1 * Math.sin(2.1 * this.time + x);
    if (hit === null) this.bubble(x, -y + bob, 0.4);
    else if (hit < 0.3) this.bubble(x, -y + bob, 0.4, hit / 0.3);
  }

  /** A buoy with a bell at the top of its mast. */
  private bell({ x, y, hit }: Thing): void {
    const { g, swim } = this;
    const rock = 0.035 * Math.sin(1.1 * swim.time + x);
    const swing =
      hit === null
        ? 0.05 * Math.sin(1.6 * swim.time + x)
        : 0.75 * Math.exp(-1.1 * hit) * Math.cos(8 * hit + 0.4);
    g.save();
    g.translate(x, -waveAt(x, swim.time));
    g.rotate(rock);
    const top = -y - 0.62;
    // A mast of two legs with rungs, closing in towards the bell.
    const half = (at: number) => 0.2 + 0.62 * (1 - at / top);
    for (const [wide, colour] of [
      [0.3, INK],
      [0.12, CREAM.dark],
    ] as const) {
      const rungs = Math.max(2, Math.round(y / 1.3));
      for (let i = 1; i <= rungs; i++) {
        const at = (top * i) / (rungs + 0.6);
        const next = (top * (i - 1)) / (rungs + 0.6);
        line(
          g,
          [
            [-half(next), next],
            [half(at), at],
            [-half(at), at],
          ],
          wide * 0.8,
          colour,
        );
      }
      for (const side of [-1, 1])
        line(
          g,
          [
            [side * half(0), 0],
            [side * half(top), top],
          ],
          wide,
          colour,
        );
    }
    solid(
      g,
      soft([
        [-1.15, 0.05],
        [-0.95, -0.42],
        [0, -0.52],
        [0.95, -0.42],
        [1.15, 0.05],
        [0.8, 0.75],
        [0, 0.95],
        [-0.8, 0.75],
      ]),
      CORAL.dark,
      '#a94c40',
      [-0.08, -0.16],
      () => {
        g.fillStyle = CREAM.flat;
        g.fillRect(-1.3, -0.2, 2.6, 0.26);
      },
    );
    g.translate(0, top);
    line(
      g,
      [
        [-0.55, 0],
        [0.55, 0],
      ],
      0.34,
    );
    line(
      g,
      [
        [-0.55, 0],
        [0.55, 0],
      ],
      0.14,
      CREAM.dark,
    );
    g.rotate(swing);
    solid(g, round(Math.sin(-swing) * 0.3, 0.98, 0.15), ORANGE.dark, ORANGE.dark);
    solid(
      g,
      soft([
        [-0.12, 0.08],
        [0.12, 0.08],
        [0.36, 0.3],
        [0.43, 0.66],
        [0.62, 0.88],
        [0.4, 0.97],
        [-0.4, 0.97],
        [-0.62, 0.88],
        [-0.43, 0.66],
        [-0.36, 0.3],
      ]),
      ORANGE.flat,
      ORANGE.dark,
      [-0.1, -0.04],
      () => {
        line(
          g,
          [
            [-0.2, 0.34],
            [-0.26, 0.62],
          ],
          0.08,
          CREAM.flat,
        );
      },
    );
    g.restore();
    if (hit !== null && hit < 0.45) this.rays(x, -y, 1.15, hit / 0.45);
  }

  /** Short strokes that go outwards, for whatever has just been hit. */
  private rays(x: number, y: number, from: number, share: number): void {
    for (let i = 0; i < 7; i++) {
      const angle = -Math.PI / 2 + (i - 3) * 0.55;
      const [near, far] = [from + 0.9 * Math.sqrt(share), from + 0.45 + 0.95 * share ** 0.4];
      if (far <= near) continue;
      const at = (r: number): Point => [x + r * Math.cos(angle), y + r * Math.sin(angle)];
      line(this.g, [at(near), at(far)], 0.1, CREAM.flat);
    }
  }

  private balloon({ x, y, hit }: Thing): void {
    const { g, time } = this;
    const bob = 0.18 * Math.sin(0.9 * time + x);
    const give = hit === null ? 0 : 0.42 * Math.exp(-3.2 * hit) * Math.cos(13 * hit);
    g.save();
    g.translate(x, -y + bob + 0.5 * Math.max(0, give));
    g.rotate(0.05 * Math.sin(0.7 * time + x));
    const sway = 0.14 * Math.sin(1.3 * time + x);
    line(
      g,
      [
        [0, 1.3],
        [sway, 2.05],
      ],
      0.07,
    );
    solid(
      g,
      soft([
        [-0.32 + sway, 2.06],
        [0.32 + sway, 2.06],
        [0.34 + sway, 2.6],
        [-0.34 + sway, 2.6],
      ]),
      CREAM.flat,
      CREAM.dark,
      [-0.08, -0.08],
    );
    g.scale(1 + 0.6 * give, 1 - give);
    const skin = soft([
      [0, -1.28],
      [0.86, -1.0],
      [1.24, -0.16],
      [0.92, 0.72],
      [0.16, 1.32],
      [-0.16, 1.32],
      [-0.92, 0.72],
      [-1.24, -0.16],
      [-0.86, -1.0],
    ]);
    solid(g, skin, CREAM.flat, CREAM.dark, [-0.16, -0.14], () => {
      for (const [side, colour] of [
        [-1, ORANGE.flat],
        [0.08, ORANGE.flat],
        [1.02, ORANGE.dark],
      ] as const) {
        g.fillStyle = colour;
        const [a, b] = [side - 0.24, side + 0.24];
        g.beginPath();
        g.moveTo(0, -1.4);
        g.bezierCurveTo(a * 1.25, -0.9, a * 1.3, 0.5, 0, 1.45);
        g.bezierCurveTo(b * 1.3, 0.5, b * 1.25, -0.9, 0, -1.4);
        g.fill();
      }
      line(
        g,
        [
          [-0.86, -0.42],
          [-0.72, -0.72],
          [-0.5, -0.92],
        ],
        0.12,
        '#fffaf0',
      );
    });
    g.restore();
    if (hit !== null && hit < 0.4) this.rays(x, -y, 1.5, hit / 0.4);
  }

  /** A line in the sky as high as it has ever been. */
  private best(left: number, right: number, size: number): void {
    const { g, swim } = this;
    const y = -swim.best;
    g.fillStyle = CREAM.flat;
    const step = 1.1 * size;
    for (let x = Math.floor(left / step) * step; x < right; x += step)
      g.fillRect(x, y - 0.03 * size, 0.45 * step, 0.06 * size);
    this.write(
      `Best ${swim.best.toFixed(1)} m`,
      right - 0.45 * size,
      y - 0.22 * size,
      0.52 * size,
      'right',
      0.16 * size,
    );
  }

  private stars(): void {
    const { g, swim, time } = this;
    for (let i = 0; i < 3; i++) {
      const angle = 5 * time + (i * 2 * Math.PI) / 3;
      const [x, y] = [swim.x + 1.1 + 1.3 * Math.cos(angle), -swim.y - 1.9 + 0.35 * Math.sin(angle)];
      const star = new Path2D();
      for (let k = 0; k < 10; k++)
        star.lineTo(
          x + (k % 2 ? 0.12 : 0.28) * Math.cos((k * Math.PI) / 5 - 1.57),
          y + (k % 2 ? 0.12 : 0.28) * Math.sin((k * Math.PI) / 5 - 1.57),
        );
      star.closePath();
      g.strokeStyle = INK;
      g.lineWidth = LINE * 1.5;
      g.lineJoin = 'round';
      g.stroke(star);
      g.fillStyle = ORANGE.flat;
      g.fill(star);
    }
  }

  /** Lettering in dots of the screen, because browsers draw a font of less than a dot badly. */
  private write(
    text: string,
    x: number,
    y: number,
    size: number,
    align: CanvasTextAlign,
    edge: number,
  ): void {
    const { g } = this;
    const { a, b, c, d, e, f } = g.getTransform();
    g.save();
    g.setTransform(1, 0, 0, 1, a * x + c * y + e, b * x + d * y + f);
    g.font = `700 ${String(size * a)}px Saira, system-ui, sans-serif`;
    g.textAlign = align;
    g.lineJoin = 'round';
    g.lineWidth = edge * a;
    g.strokeStyle = INK;
    g.strokeText(text, 0, 0);
    g.fillStyle = CREAM.flat;
    g.fillText(text, 0, 0);
    g.restore();
  }

  private speak(size: number, top: number): void {
    const { g } = this;
    for (const { text, big, x, y, age } of this.words) {
      const come = Math.min(1, age / 0.14);
      const go = 1 - between(age, 1.08, 1.25);
      const grown = come * go * (1 + 0.18 * Math.sin(Math.PI * Math.min(1, age / 0.26)));
      if (grown <= 0) continue;
      g.save();
      g.translate(x, Math.max(top, y - 0.5 * age));
      g.scale(grown * size, grown * size);
      this.write(text, 0, 0, big ? 0.95 : 0.78, 'center', 0.24);
      g.restore();
    }
  }
}
