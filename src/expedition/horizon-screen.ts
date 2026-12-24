import { CanvasTexture, SRGBColorSpace } from 'three';
import { built, doors, FLOOR, KEEL, pool, rooms, sail, sections, seams } from './horizon-plan';

/** Everything that the consoles on the bridge show. */
export interface HorizonReadings {
  /** Metres per second along her. Astern is negative. */
  readonly speed: number;
  /** Metres of water over her deck, and how much of it she is built for. */
  readonly depth: number;
  readonly rated: number;
  /** Radians, as her turn about +Y: 0 is north, and it grows to port. */
  readonly heading: number;
  /** The heading that she keeps by herself, or null. */
  readonly course: number | null;
  /** Radians. Bow up, and starboard side up, are positive. */
  readonly pitch: number;
  readonly roll: number;
  /** 0 to 1. */
  readonly charge: number;
  readonly hull: number;
  readonly tanks: number;
  /** Charge gained or lost each second. */
  readonly flow?: number;
  /** Metres of water under her keel, or Infinity where the sounder finds no bottom. */
  readonly under: number;
  /** The lever, from -1 to 1. */
  readonly throttle: number;
  readonly power: Readonly<Record<'drive' | 'pumps' | 'house' | 'bay', boolean>>;
  /** Metres of chain that are out, or null with the anchor home. */
  readonly chain?: number | null;
  /** One for each of the seams, 0 to 1. */
  readonly leaks?: readonly number[];
  readonly lights?: boolean;
  readonly quiet?: boolean;
  /** A word or two for the state line, and whether it is a warning. */
  readonly state: string;
  readonly alarm: boolean;
}

/** Each of the four screens has a quarter of the picture. */
const [WIDE, HIGH] = [512, 296];
const EVERY = 0.1;
/** Seconds between two marks of the sounder, and how many of them it remembers. */
const PING = 0.5;
const MARKS = 84;

const ink = '#9ff7e4';
const faint = '#2f6f70';
const dim = '#123238';
const night = '#041217';
const warn = '#ffb35c';
const red = '#ff6a4d';
const sand = '#c89a5c';
const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const degrees = (radians: number) => (radians * 180) / Math.PI;
const mixed = (a: number, b: number, t: number) => a + (b - a) * t;

type Quarter = 'helm' | 'sounder' | 'plant' | 'board';
const corners: Readonly<Record<Quarter, readonly [number, number]>> = {
  helm: [0, 0],
  sounder: [WIDE, 0],
  plant: [0, HIGH],
  board: [WIDE, HIGH],
};

/** The four screens on the bridge. One is drawn at a time, and none of them ten times a second. */
export class HorizonScreen {
  private readonly canvas = document.createElement('canvas');
  readonly texture: CanvasTexture;
  private readonly last = new Map<Quarter, string>();
  private wait = 0;
  private turn = 0;
  private ping = 0;
  private time = 0;
  /** Depth of her deck and of the ground at every mark, the newest last. */
  private readonly trace: [depth: number, ground: number][] = [];

  constructor() {
    this.canvas.width = WIDE * 2;
    this.canvas.height = HIGH * 2;
    this.texture = new CanvasTexture(this.canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.generateMipmaps = false;
    this.texture.anisotropy = 4;
  }

  draw(dt: number, now: HorizonReadings): void {
    this.time += dt;
    this.ping -= dt;
    if (this.ping <= 0) {
      this.ping = PING;
      this.trace.push([now.depth, now.depth - KEEL + 2.1 + Math.min(200, now.under)]);
      if (this.trace.length > MARKS) this.trace.shift();
      this.last.delete('sounder');
    }
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = EVERY / 2;
    const c = this.canvas.getContext('2d');
    if (!c) return;
    const beat = now.alarm && this.time % 1 < 0.5;
    const list: readonly (readonly [Quarter, string, () => void])[] = [
      [
        'helm',
        [
          now.speed.toFixed(1),
          now.depth.toFixed(1),
          now.heading.toFixed(2),
          now.course?.toFixed(2),
          now.pitch.toFixed(2),
          now.roll.toFixed(2),
          now.throttle.toFixed(2),
          now.state,
          beat,
        ].join(),
        () => {
          this.helm(c, now, beat);
        },
      ],
      [
        'plant',
        [
          now.charge.toFixed(2),
          now.tanks.toFixed(2),
          Math.sign(Math.round((now.flow ?? 0) * 20)),
          Object.values(now.power).join(),
          now.lights,
          now.quiet,
          now.chain?.toFixed(0),
          now.throttle.toFixed(1),
        ].join(),
        () => {
          this.plant(c, now);
        },
      ],
      [
        'sounder',
        'ground',
        () => {
          this.sounder(c, now);
        },
      ],
      [
        'board',
        [now.hull.toFixed(2), now.leaks?.map((leak) => leak > 0.02).join(), now.rated, beat].join(),
        () => {
          this.board(c, now, beat);
        },
      ],
    ];
    // Whichever has something new to show gets its turn, the one that waited longest first.
    for (let i = 0; i < list.length; i++) {
      const at = (this.turn + i) % list.length;
      const [name, key, paint] = list[at] ?? [];
      if (!name || !paint || this.last.get(name) === key) continue;
      this.last.set(name, key ?? '');
      this.turn = at + 1;
      c.save();
      c.translate(...corners[name]);
      c.beginPath();
      c.rect(0, 0, WIDE, HIGH);
      c.clip();
      c.fillStyle = night;
      c.fillRect(0, 0, WIDE, HIGH);
      paint();
      c.restore();
      this.texture.needsUpdate = true;
      return;
    }
  }

  /** In front of whoever steers: an artificial horizon with her speed, her depth and her heading. */
  private helm(c: CanvasRenderingContext2D, now: HorizonReadings, beat: boolean): void {
    const [cx, cy, r] = [WIDE / 2, 150, 92];
    c.save();
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.clip();
    c.translate(cx, cy);
    c.rotate(now.roll);
    const lift = degrees(now.pitch) * 4;
    c.fillStyle = '#0d3a48';
    c.fillRect(-200, -260 + lift, 400, 260);
    c.fillStyle = '#5b3a22';
    c.fillRect(-200, lift, 400, 260);
    c.fillStyle = ink;
    c.fillRect(-200, lift - 1.5, 400, 3);
    for (const mark of [-20, -10, 10, 20]) {
      c.fillStyle = mark % 20 ? faint : ink;
      c.fillRect(-26, lift - mark * 4 - 1, 52, 2);
    }
    c.restore();
    c.strokeStyle = faint;
    c.lineWidth = 3;
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.stroke();
    // Herself, from astern: the one thing on it that stands still.
    c.strokeStyle = warn;
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(cx - 58, cy);
    c.lineTo(cx - 18, cy);
    c.arc(cx, cy, 18, Math.PI, 0, true);
    c.lineTo(cx + 58, cy);
    c.moveTo(cx, cy - 18);
    c.lineTo(cx, cy - 32);
    c.stroke();

    this.compass(c, now, 8);
    text(c, Math.abs(now.speed).toFixed(1), 16, 128, 58);
    text(
      c,
      now.speed < -0.05 ? 'm/s ASTERN' : 'm/s',
      18,
      154,
      18,
      now.speed < -0.05 ? warn : faint,
    );
    // The lever, as far as it is pushed.
    c.fillStyle = dim;
    c.fillRect(18, 176, 118, 14);
    c.fillStyle = now.throttle < 0 ? warn : ink;
    c.fillRect(77, 176, now.throttle * 59, 14);
    c.fillStyle = ink;
    c.fillRect(76, 172, 2, 22);
    text(c, 'ASTERN', 18, 210, 13, faint);
    text(c, 'AHEAD', 136, 210, 13, faint, 'right');

    const deep = now.depth > now.rated * 0.92;
    text(
      c,
      now.depth.toFixed(now.depth < 100 ? 1 : 0),
      WIDE - 16,
      128,
      58,
      deep ? warn : ink,
      'right',
    );
    text(c, 'm OVER DECK', WIDE - 16, 154, 18, faint, 'right');
    const share = Math.min(1, now.depth / Math.max(1, now.rated));
    c.fillStyle = dim;
    c.fillRect(WIDE - 134, 176, 118, 14);
    c.fillStyle = deep ? warn : ink;
    c.fillRect(WIDE - 134, 176, 118 * share, 14);
    text(c, `BUILT FOR ${now.rated.toFixed(0)}`, WIDE - 16, 210, 13, faint, 'right');

    c.fillStyle = now.alarm ? (beat ? warn : '#7a4a1c') : '#0b2f36';
    c.fillRect(0, HIGH - 42, WIDE, 42);
    text(
      c,
      now.state.toUpperCase(),
      WIDE / 2,
      HIGH - 12,
      25,
      now.alarm ? '#1b0f02' : ink,
      'center',
    );
  }

  /** A strip of compass points that slides under a fixed mark, with the course on it. */
  private compass(c: CanvasRenderingContext2D, now: HorizonReadings, top: number): void {
    const heading = (720 - degrees(now.heading)) % 360;
    c.save();
    c.beginPath();
    c.rect(14, top, WIDE - 28, 34);
    c.clip();
    for (let mark = -90; mark <= 450; mark += 15) {
      const x = WIDE / 2 + (mark - heading) * 2.7;
      if (x < 0 || x > WIDE) continue;
      if (mark % 45 === 0)
        text(c, points[(mark / 45 + 8) % 8] ?? '', x, top + 25, 23, ink, 'center');
      else {
        c.fillStyle = faint;
        c.fillRect(x - 1, top + 12, 2, 13);
      }
    }
    if (now.course !== null) {
      const off = degrees(
        Math.atan2(Math.sin(now.heading - now.course), Math.cos(now.heading - now.course)),
      );
      const x = Math.max(24, Math.min(WIDE - 24, WIDE / 2 + off * 2.7));
      c.fillStyle = warn;
      c.beginPath();
      c.moveTo(x, top + 34);
      c.lineTo(x - 9, top + 18);
      c.lineTo(x + 9, top + 18);
      c.fill();
    }
    c.restore();
    c.fillStyle = warn;
    c.fillRect(WIDE / 2 - 1.5, top + 34, 3, 9);
  }

  /** To port: what the sounder has drawn of the ground, with her own way through the water over it. */
  private sounder(c: CanvasRenderingContext2D, now: HorizonReadings): void {
    const { trace } = this;
    const [top, foot] = [40, HIGH - 14];
    const deepest =
      Math.max(
        24,
        ...trace.map(([depth, ground]) => Math.max(depth + 14, Math.min(ground, depth + 60))),
      ) * 1.12;
    const y = (metres: number) => mixed(top, foot, Math.min(1.2, metres / deepest));
    const x = (i: number) => WIDE - 20 - (trace.length - 1 - i) * ((WIDE - 78) / MARKS);
    c.strokeStyle = dim;
    c.lineWidth = 1.5;
    const step = deepest > 160 ? 50 : deepest > 70 ? 20 : 10;
    for (let metres = 0; metres < deepest; metres += step) {
      c.beginPath();
      c.moveTo(46, y(metres));
      c.lineTo(WIDE - 12, y(metres));
      c.stroke();
      text(c, String(metres), 40, y(metres) + 5, 14, faint, 'right');
    }
    // The ground, hard along its edge and fading into it.
    const shade = c.createLinearGradient(0, top, 0, foot);
    shade.addColorStop(0, sand);
    shade.addColorStop(1, '#3a2716');
    c.fillStyle = shade;
    c.beginPath();
    c.moveTo(x(0), HIGH);
    for (const [i, [, ground]] of trace.entries()) c.lineTo(x(i), y(ground));
    c.lineTo(x(trace.length - 1), HIGH);
    c.fill();
    const line = (tint: string, width: number, which: 0 | 1) => {
      c.strokeStyle = tint;
      c.lineWidth = width;
      c.beginPath();
      for (const [i, mark] of trace.entries()) c.lineTo(x(i), y(mark[which]));
      c.stroke();
    };
    line('#ffe0a6', 3, 1);
    line(ink, 2, 0);
    const own = y(now.depth);
    c.fillStyle = warn;
    c.beginPath();
    c.ellipse(WIDE - 26, own + 3, 15, 6, 0, 0, Math.PI * 2);
    c.fill();
    c.fillRect(WIDE - 30, own - 9, 8, 8);
    text(c, 'SOUNDER', 14, 24, 18, faint);
    const near = now.under < 6;
    const found = Number.isFinite(now.under);
    text(
      c,
      found ? `${now.under.toFixed(1)} m UNDER KEEL` : 'NO BOTTOM',
      WIDE - 14,
      25,
      21,
      near ? warn : ink,
      'right',
    );
  }

  /** To starboard: what is in her tanks and in her cells, and what has power. */
  private plant(c: CanvasRenderingContext2D, now: HorizonReadings): void {
    text(c, 'TANKS', 14, 26, 18, faint);
    text(c, `${String(Math.round(now.tanks * 100))}%`, WIDE / 2 - 22, 27, 22, ink, 'right');
    const [x0, y0, long] = [22, 74, WIDE / 2 - 48];
    c.save();
    side(c, x0, y0, long);
    c.clip();
    c.fillStyle = dim;
    c.fillRect(0, 0, WIDE, HIGH);
    c.fillStyle = '#2f8f9a';
    const high = long * 0.17;
    c.fillRect(0, y0 + high * (1 - now.tanks) - 2, WIDE, HIGH);
    c.restore();
    side(c, x0, y0, long);
    c.strokeStyle = ink;
    c.lineWidth = 2;
    c.stroke();

    const low = now.charge < 0.2;
    text(c, 'CELLS', WIDE / 2 + 8, 26, 18, faint);
    const flow = Math.sign(Math.round((now.flow ?? 0) * 20));
    text(
      c,
      `${flow > 0 ? '+' : ''}${String(Math.ceil(now.charge * 100))}%`,
      WIDE - 16,
      27,
      22,
      low ? warn : ink,
      'right',
    );
    for (let cell = 0; cell < 24; cell++) {
      c.fillStyle = cell < now.charge * 24 ? (low ? warn : ink) : dim;
      c.fillRect(WIDE / 2 + 8 + (cell % 12) * 19.4, 44 + Math.floor(cell / 12) * 34, 15, 28);
    }
    for (const [i, name] of (['drive', 'pumps', 'house', 'bay'] as const).entries()) {
      const x = 14 + i * 123;
      const on = now.power[name];
      c.fillStyle = on ? '#0f4a49' : '#3a1a14';
      c.fillRect(x, 142, 114, 62);
      c.fillStyle = on ? ink : red;
      c.fillRect(x, 142, 114, 5);
      text(c, name.toUpperCase(), x + 57, 172, 21, on ? ink : red, 'center');
      text(c, on ? 'ON' : 'OFF', x + 57, 195, 17, on ? faint : red, 'center');
    }
    const chain = now.chain ?? null;
    for (const [i, [words, on]] of (
      [
        [now.lights ? 'FLOODS ON' : 'FLOODS OFF', now.lights === true],
        [now.quiet ? 'QUIET' : 'FULL VOICE', now.quiet === true],
        [chain === null ? 'ANCHOR HOME' : `CHAIN ${chain.toFixed(0)} m`, chain !== null],
      ] as const
    ).entries()) {
      const x = 14 + i * 164;
      c.strokeStyle = on ? ink : dim;
      c.lineWidth = 2;
      c.strokeRect(x, 226, 154, 46);
      text(c, words, x + 77, 256, 19, on ? ink : faint, 'center');
    }
  }

  /** On its own by the door: her plan from above, and where she is hurt. */
  private board(c: CanvasRenderingContext2D, now: HorizonReadings, beat: boolean): void {
    const scale = (WIDE - 40) / 39;
    const x = (along: number) => WIDE - 24 - (17.6 - along) * scale;
    const y = (across: number) => 150 + across * scale * 1.18;
    const box = (tint: string, [a, b, , , e, f]: readonly number[], fill = false) => {
      const [x0, x1, z0, z1] = [x(a ?? 0), x(b ?? 0), y(e ?? 0), y(f ?? 0)];
      c.strokeStyle = c.fillStyle = tint;
      if (fill) c.fillRect(x0, z0, x1 - x0, z1 - z0);
      else c.strokeRect(x0, z0, x1 - x0, z1 - z0);
    };
    const worn = now.hull < 0.35;
    c.beginPath();
    for (const { x: along, half } of sections) c.lineTo(x(along), y(-half));
    for (const { x: along, half } of [...sections].reverse()) c.lineTo(x(along), y(half));
    c.closePath();
    c.fillStyle = worn ? '#3a1a14' : '#0b2f36';
    c.fill();
    c.strokeStyle = worn ? red : ink;
    c.lineWidth = 3;
    c.stroke();
    c.lineWidth = 1.5;
    for (const room of Object.values(rooms)) box(faint, room);
    box('#1d6f7c', [pool.aft, pool.fore, 0, 0, -pool.half, pool.half], true);
    box(dim, [sail.aft, sail.fore, 0, 0, -0.8, 0.8], false);
    box('#17545a', built.port_engine, true);
    box('#17545a', built.starboard_engine, true);
    box(ink, built.core, true);
    for (const [name, [open, shut]] of Object.entries(doors)) {
      const across = name === 'workshop' || name === 'quarters' ? -0.91 : 0.91;
      box(night, [open, shut, FLOOR, 0, across - 0.12, across + 0.12], true);
    }
    let open = 0;
    for (const [i, { at }] of seams.entries()) {
      if ((now.leaks?.[i] ?? 0) <= 0.02) continue;
      open++;
      c.fillStyle = beat ? red : warn;
      c.beginPath();
      c.arc(x(at[0]), y(at[2]), beat ? 13 : 9, 0, Math.PI * 2);
      c.fill();
      text(c, '!', x(at[0]), y(at[2]) + 7, 20, night, 'center');
    }
    text(c, 'HULL', 16, 34, 20, faint);
    text(c, `${String(Math.ceil(now.hull * 100))}%`, 74, 36, 30, worn ? red : ink);
    const words = open
      ? `${String(open)} SEAM${open > 1 ? 'S' : ''} OPEN`
      : worn
        ? 'BADLY WORN'
        : 'TIGHT';
    text(c, words, WIDE - 16, 36, 24, open || worn ? (beat ? red : warn) : ink, 'right');
    text(c, 'BOW', WIDE - 14, HIGH - 14, 16, faint, 'right');
    for (let cell = 0; cell < 20; cell++) {
      c.fillStyle = cell < now.hull * 20 ? (worn ? red : ink) : dim;
      c.fillRect(16 + cell * 20, HIGH - 32, 16, 18);
    }
  }

  dispose(): void {
    this.texture.dispose();
  }
}

/** Her outline from the side. */
function side(c: CanvasRenderingContext2D, x0: number, y0: number, long: number): void {
  const high = long * 0.17;
  c.beginPath();
  c.moveTo(x0, y0 + high * 0.3);
  c.lineTo(x0 + long * 0.1, y0);
  c.lineTo(x0 + long * 0.36, y0);
  c.lineTo(x0 + long * 0.38, y0 - high * 0.55);
  c.lineTo(x0 + long * 0.5, y0 - high * 0.55);
  c.lineTo(x0 + long * 0.51, y0);
  c.lineTo(x0 + long * 0.86, y0);
  c.quadraticCurveTo(x0 + long, y0 + high * 0.1, x0 + long, y0 + high * 0.45);
  c.quadraticCurveTo(x0 + long * 0.97, y0 + high, x0 + long * 0.84, y0 + high);
  c.lineTo(x0 + long * 0.16, y0 + high);
  c.closePath();
}

function text(
  c: CanvasRenderingContext2D,
  words: string,
  x: number,
  y: number,
  size: number,
  tint = ink,
  align: CanvasTextAlign = 'left',
): void {
  c.font = `600 ${String(size)}px ui-monospace, monospace`;
  c.textAlign = align;
  c.fillStyle = tint;
  c.fillText(words, x, y);
}
