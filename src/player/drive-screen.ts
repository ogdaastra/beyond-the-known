import { PlaneGeometry, type Object3D } from 'three';
import { Fall } from './bracelet';
import { DIM, FAINT, GLASS, INK, LIT, Screen, WARM } from './tool-screens';

/** Seconds of being in view that a warning takes up the screen before it goes into the corner. */
export const LARGE = 3.4;
/** Seconds that one takes to go once it is solved. */
const FADE = 0.45;
/** Health that is worth a warning, and once more. The bracelet beeps at the same two. */
const HURT = [0.5, 0.25] as const;
/** So much above the first of them it is solved. */
const HEALED = 0.05;
/** Charge at which the motors have little left. */
const SCARCE = 0.2;
/** Metres back above the suit's limit at which too deep is solved, so that a swell does not undo it. */
const CLEAR = 1;
/** Metres per second of swimming that put it on the screen, and that keep it there. */
const PADDLE = { on: 0.3, off: 0.12 } as const;
/** Seconds without a stroke before it goes, so that a glide does not blink. */
const GLIDE = 0.7;
/** Pixels a second that the wave runs at an easy pace, and between two swells of it. */
const RUN = 74;
const SWELL = 176;
/** Where the wave leaves the fan, and where it goes up into the battery. */
const WIRE = { from: 440, to: 51, y: 69 } as const;
const ALARM = '#ff7d55';
const [WIDE, HIGH] = [480, 270];
const EDGE = 26;
/** A warning in the corner. */
const CHIP = { wide: 132, high: 52, gap: 8, edge: 12 };
/**
 * So that three leave the battery in sight: how wide the others are then, and too deep in the corner,
 * which needs no figure because the depth stands under it.
 */
const NARROW = 96;
const MARK = 52;
/** What needs no figure in the corner. */
const marks: ReadonlySet<string> = new Set(['fast', 'deep']);
/** Redraws a second while somebody only turns. */
const RATE = 20;

const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;
/** The most urgent first. */
const urgency = ['fast', 'air', 'deep', 'health'] as const;
export type Trouble = (typeof urgency)[number];
const names: Record<Trouble, string> = {
  fast: 'Too fast',
  air: 'Oxygen',
  deep: 'Too deep',
  health: 'Health',
};

export interface DriveReading {
  readonly now: number;
  readonly still: boolean;
  /** Radians, clockwise from north. */
  readonly bearing: number;
  readonly depth: number;
  /** From 0 to 1, or null while it is on its way out of the hands. */
  readonly charge: number | null;
  readonly air: { readonly level: number; readonly low: boolean };
  readonly health: number;
  /** Metres per second of their own swimming that charge it now. */
  readonly legwork?: number;
  /** The way that they are going faster than their blood can bear. */
  readonly rush?: 'up' | 'down' | null;
  /** Metres that the suit is made for, and whether the sea is getting the better of it. */
  readonly suit: { readonly rated: number; readonly crushing: boolean };
}

/** Left, top, width and height on the screen. */
type Box = readonly [x: number, y: number, wide: number, high: number];

interface Warning {
  readonly kind: Trouble;
  /** A share of what there was, or for too deep the metres. */
  level: number;
  /** Seconds that it has been seen large. */
  seen: number;
  /** From 1, and down to 0 once it is solved. */
  light: number;
  solved: boolean;
  box: Box | null;
}

/** What is wrong, and where on the screen it says so: large at first, and then in the corner. */
export class Warnings {
  private readonly all: Warning[] = [];
  private readonly hurt = new Fall(HURT);
  private up = false;

  get list(): readonly Warning[] {
    return this.all;
  }

  /** The one that has the screen now. */
  private large: Warning | null = null;

  /** `dt` is the time that somebody could see it for. */
  update(
    dt: number,
    still: boolean,
    {
      air,
      health,
      depth,
      suit,
      rush,
    }: Pick<DriveReading, 'air' | 'health' | 'depth' | 'suit' | 'rush'>,
  ): void {
    const again = this.hurt.passed(health);
    const hurt = this.all.some(({ kind, solved }) => kind === 'health' && !solved);
    const under = this.all.some(({ kind, solved }) => kind === 'deep' && !solved);
    if (rush) this.up = rush === 'up';
    this.set('fast', !!rush, Number(this.up), false);
    this.set('air', air.low, air.level, false);
    this.set('deep', suit.crushing || (under && depth > suit.rated - CLEAR), depth, false);
    this.set('health', health <= HURT[0] + (hurt ? HEALED : 0), health, again);
    // Only what has had the screen counts as seen, so whatever waits gets its turn after.
    if (this.large) this.large.seen += dt;
    for (const warning of this.all) {
      if (warning.solved) warning.light -= still ? 1 : dt / FADE;
    }
    for (let i = this.all.length - 1; i >= 0; i--)
      if ((this.all[i]?.light ?? 0) <= 0) this.all.splice(i, 1);
    this.place(dt, still);
  }

  private set(kind: Trouble, low: boolean, level: number, again: boolean): void {
    let warning = this.all.find((one) => one.kind === kind);
    if (!warning) {
      if (!low) return;
      warning = { kind, level, seen: 0, light: 1, solved: false, box: null };
      this.all.push(warning);
    }
    if (low && (warning.solved || again)) {
      warning.seen = 0;
      warning.light = 1;
    }
    warning.solved = !low;
    warning.level = level;
  }

  /** The most urgent that is new has the screen, and the rest wait in the corner. */
  private place(dt: number, still: boolean): void {
    this.all.sort((a, b) => urgency.indexOf(a.kind) - urgency.indexOf(b.kind));
    this.large = this.all.find(({ seen }) => seen < LARGE) ?? null;
    const small = this.all.filter((warning) => warning !== this.large);
    const top = small.length ? CHIP.edge + CHIP.high + CHIP.gap : 8;
    const chip = small.length > 2 ? NARROW : CHIP.wide;
    let right = WIDE - CHIP.edge;
    const corner = new Map(
      small.map((warning) => {
        const wide = marks.has(warning.kind) ? MARK : chip;
        right -= wide + CHIP.gap;
        return [warning, [right + CHIP.gap, CHIP.edge, wide, CHIP.high] as const];
      }),
    );
    for (const warning of this.all) {
      const goal: Box = corner.get(warning) ?? [8, top, WIDE - 16, HIGH - 8 - top];
      // It opens out of the middle of the place that it is going to have.
      const from: Box = warning.box ?? [
        goal[0] + goal[2] * 0.12,
        goal[1] + goal[3] * 0.12,
        goal[2] * 0.76,
        goal[3] * 0.76,
      ];
      const step = still ? 1 : 1 - Math.exp(-dt * 10);
      const near = goal.every((value, i) => Math.abs(value - (from[i] ?? 0)) < 0.5);
      const at = (i: 0 | 1 | 2 | 3) => (near ? goal[i] : from[i] + (goal[i] - from[i]) * step);
      warning.box = [at(0), at(1), at(2), at(3)];
    }
  }
}

/** Charging by swimming: a small fan, and a wave that runs from it into the battery. */
export class Legwork {
  /** From 0 to 1, how much of it can be seen. */
  light = 0;
  /** Pixels that the wave has run. */
  run = 0;
  private pace = 0;
  private rest = Infinity;

  /** `hidden` while something is wrong, which matters more. */
  update(dt: number, still: boolean, swum: number, hidden: boolean): void {
    if (swum > (this.rest < GLIDE ? PADDLE.off : PADDLE.on)) this.rest = 0;
    else this.rest += dt;
    const on = this.rest < GLIDE && !hidden;
    if (still) this.light = Number(on);
    else this.light = Math.max(0, Math.min(1, this.light + (on ? dt / 0.5 : -dt / 0.35)));
    // The faster they swim the faster it runs, but never so fast that it catches the eye.
    const wanted = Math.min(1.5, Math.max(0.45, swum / 2.2));
    this.pace += (wanted - this.pace) * (1 - Math.exp(-dt * 3));
    if (!still && this.light) this.run = (this.run + dt * RUN * this.pace) % (SWELL * 60);
  }

  /** From 0 to 1, how much of a swell is at this distance from the fan. */
  private swell(far: number): number {
    const off = (((far - this.run) % SWELL) + SWELL) % SWELL;
    return Math.max(0, 1 - Math.min(off, SWELL - off) / 44) ** 1.5;
  }

  draw(pen: CanvasRenderingContext2D, charge: number, still: boolean): void {
    if (!this.light) return;
    const eased = 1 - (1 - this.light) ** 3;
    const { from, to, y } = WIRE;
    const length = from - to;
    pen.save();
    pen.globalAlpha = eased;
    pen.fillStyle = pen.strokeStyle = LIT;
    pen.font = '500 36px Saira, sans-serif';
    pen.textAlign = 'right';
    pen.fillText('Legwork', from - 26, 52);

    pen.translate(from, 39);
    pen.rotate((this.run / SWELL) * Math.PI * 2);
    for (let blade = 0; blade < 3; blade++) {
      pen.rotate((Math.PI * 2) / 3);
      pen.beginPath();
      pen.moveTo(0, 0);
      pen.bezierCurveTo(-9, -5, -8, -16, 1, -17);
      pen.bezierCurveTo(7, -14, 4, -6, 0, 0);
      pen.fill();
    }
    pen.restore();

    // It comes out of the fan and reaches the battery as it lights up.
    pen.save();
    pen.strokeStyle = LIT;
    pen.lineWidth = 3;
    // Round ends would lie over each other, and show as dots.
    pen.lineCap = 'butt';
    const height = (far: number) =>
      still ? y : y - Math.sin(((far - this.run) / SWELL) * Math.PI * 8) * 5 * this.swell(far);
    for (let far = 0; far < length * eased; far += 4) {
      pen.globalAlpha = eased * (still ? 0.5 : 0.22 + 0.78 * this.swell(far));
      pen.beginPath();
      pen.moveTo(from - far, height(far));
      pen.lineTo(from - Math.min(far + 4, length), height(far + 4));
      pen.stroke();
    }
    if (eased > 0.98) {
      const arrived = still ? 0.5 : this.swell(length);
      pen.globalAlpha = 0.22 + 0.78 * arrived;
      pen.beginPath();
      pen.moveTo(to, height(length));
      pen.lineTo(to, 56);
      pen.stroke();
      // What it brings shows for a moment on top of the charge.
      pen.globalAlpha = arrived * 0.7;
      pen.fillStyle = LIT;
      pen.fillRect(EDGE + 6 + 38 * charge, 30, Math.min(7, 38 * (1 - charge)), 16);
    }
    pen.restore();
  }
}

function heart(pen: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  pen.beginPath();
  pen.moveTo(x, y + r * 0.95);
  pen.bezierCurveTo(x - r * 1.7, y - r * 0.15, x - r * 0.75, y - r * 1.35, x, y - r * 0.4);
  pen.bezierCurveTo(x + r * 0.75, y - r * 1.35, x + r * 1.7, y - r * 0.15, x, y + r * 0.95);
  pen.fill();
}

/** Two marks that point up. */
function rising(pen: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  pen.save();
  pen.translate(x, y);
  pen.scale(1, -1);
  sinking(pen, 0, 0, r);
  pen.restore();
}

/** Two marks that point down. */
function sinking(pen: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  pen.lineWidth = r * 0.32;
  for (const up of [-0.75, 0.15]) {
    pen.beginPath();
    pen.moveTo(x - r * 0.75, y + r * up);
    pen.lineTo(x, y + r * (up + 0.65));
    pen.lineTo(x + r * 0.75, y + r * up);
    pen.stroke();
  }
}

function bubbles(pen: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  pen.lineWidth = r * 0.24;
  for (const [across, up, size] of [
    [-0.28, 0.3, 0.6],
    [0.62, -0.12, 0.34],
    [0, -0.78, 0.24],
  ] as const) {
    pen.beginPath();
    pen.arc(x + across * r, y + up * r, size * r, 0, Math.PI * 2);
    pen.stroke();
  }
}

const icons: Record<Trouble, typeof heart> = {
  fast: rising,
  air: bubbles,
  deep: sinking,
  health: heart,
};

/** The glass on the back of a drive: charge, depth and direction, and whatever is running out. */
export class DriveScreen {
  /** Made for the first drive that has a place for it. */
  private screen: Screen | null = null;
  readonly warnings = new Warnings();
  private readonly legwork = new Legwork();
  private on: Object3D | null = null;
  private last = -1;
  private drawn = -1;

  update(view: DriveReading, model: Object3D | null): void {
    const { now, still, charge } = view;
    const dt = this.last < 0 ? 0 : Math.max(0, Math.min(0.1, now - this.last));
    this.last = now;
    if (model !== this.on) {
      this.on = model;
      const pane = model?.getObjectByName('skimmer-pane');
      if (pane) {
        this.screen ??= new Screen('drive-display', new PlaneGeometry(1, 1), WIDE, HIGH);
        pane.add(this.screen.mesh);
      } else this.screen?.mesh.removeFromParent();
    }
    // Nobody has seen a warning yet that came while the drive was put away.
    const seen = !!model?.visible && charge !== null;
    this.warnings.update(seen ? dt : 0, still, view);
    const wrong = this.warnings.list.length > 0;
    this.legwork.update(dt, still, seen ? (view.legwork ?? 0) : 0, wrong);
    if (!seen || (now - this.drawn < 1 / RATE && now >= this.drawn)) return;
    this.drawn = now;
    this.draw(view, charge);
  }

  private draw({ now, still, bearing, depth, suit }: DriveReading, charge: number): void {
    const list = this.warnings.list;
    const turn = ((((bearing * 180) / Math.PI) % 360) + 360) % 360;
    const heading = Math.round(turn) % 360;
    const metres = String(Math.max(0, Math.floor(depth)));
    const percent = Math.ceil(charge * 100);
    const large = list.some(({ seen }) => seen < LARGE);
    const beat = large && !still ? Math.round(now * RATE) : 0;
    const key = [
      ...[heading, metres, percent, beat, Math.round(suit.rated)],
      ...[this.legwork.light.toFixed(2), this.legwork.light ? Math.round(this.legwork.run) : 0],
      ...list.flatMap(({ kind, level, light, box }) => [
        ...[kind, Math.ceil(level * 100), light.toFixed(2)],
        ...(box ?? []).map(Math.round),
      ]),
    ].join('|');
    this.screen?.show(key, (pen) => {
      const say = (
        text: string,
        x: number,
        y: number,
        size: number,
        colour: string,
        align: CanvasTextAlign = 'left',
      ) => {
        pen.font = `500 ${String(size)}px Saira, sans-serif`;
        pen.textAlign = align;
        pen.fillStyle = colour;
        pen.fillText(text, x, y);
      };
      // The battery, as what it is.
      const tone = percent <= SCARCE * 100 ? WARM : LIT;
      pen.strokeStyle = tone;
      pen.lineWidth = 4;
      pen.strokeRect(EDGE, 24, 50, 28);
      pen.fillStyle = tone;
      pen.fillRect(EDGE + 54, 32, 5, 12);
      pen.fillRect(EDGE + 6, 30, 38 * charge, 16);
      say(percent ? `${String(percent)}%` : 'Empty', EDGE + 70, 52, 40, tone);
      this.legwork.draw(pen, charge, still);

      say(metres, EDGE - 4, 170, 118, LIT);
      say('m', EDGE + pen.measureText(metres).width + 6, 170, 46, DIM);
      say(points[Math.round(turn / 45) % 8] ?? 'N', WIDE - EDGE, 170, 78, INK, 'right');

      // A band of the horizon goes by along the foot, under a mark for straight ahead.
      const [middle, reach] = [WIDE / 2, WIDE / 2 - EDGE];
      const pitch = 3;
      for (let mark = Math.ceil((turn - reach / pitch) / 15) * 15; ; mark += 15) {
        const x = middle + (mark - turn) * pitch;
        if (x > middle + reach) break;
        const name = mark % 45 ? null : points[(((mark / 45) % 8) + 8) % 8];
        const near = Math.abs(x - middle) < 45 * pitch * 0.5;
        if (name) say(name, x, 254, 32, near ? INK : DIM, 'center');
        else {
          pen.fillStyle = near ? LIT : DIM;
          pen.fillRect(x - 2, 233, 4, 18);
        }
      }
      pen.fillStyle = FAINT;
      pen.fillRect(EDGE, 212, reach * 2, 3);
      pen.fillStyle = INK;
      pen.beginPath();
      pen.moveTo(middle - 11, 200);
      pen.lineTo(middle + 11, 200);
      pen.lineTo(middle, 218);
      pen.fill();

      // The largest first, so that the corner is never covered.
      for (const warning of list.toSorted((a, b) => (b.box?.[2] ?? 0) - (a.box?.[2] ?? 0)))
        this.warn(pen, warning, beat, Math.round(suit.rated));
    });
  }

  private warn(
    pen: CanvasRenderingContext2D,
    { kind, level, light, box }: Warning,
    beat: number,
    rated: number,
  ): void {
    if (!box) return;
    const [x, y, wide, high] = box;
    // How far it is from being a chip in the corner.
    const open = Math.max(0, Math.min(1, (high - CHIP.high) / 120));
    const mix = (small: number, big: number) => small + (big - small) * open;
    pen.globalAlpha = Math.max(0, light);
    pen.fillStyle = GLASS;
    pen.fillRect(x - 6, y - 6, wide + 12, high + 12);
    pen.fillStyle = ALARM;
    pen.beginPath();
    pen.roundRect(x, y, wide, high, 8);
    pen.fill();
    // It swells and fades about once a second, and never flashes.
    if (beat) {
      pen.globalAlpha = Math.max(0, light) * 0.16 * (0.5 + 0.5 * Math.sin((beat / RATE) * 6.5));
      pen.fillStyle = GLASS;
      pen.fill();
      pen.globalAlpha = Math.max(0, light);
    }
    pen.fillStyle = pen.strokeStyle = GLASS;
    pen.textAlign = 'center';
    const word = names[kind];
    const size = Math.min(48, wide * 0.17);
    pen.font = `600 ${String(size)}px Saira, sans-serif`;
    const across = pen.measureText(word).width;
    // By whole pixels, as the key that says when to draw again is.
    const narrow = Math.round(wide) <= NARROW;
    const deep = kind === 'deep';
    const mark = marks.has(kind);
    const r = mix(narrow && !mark ? 10 : 14, size * 0.42);
    const head = y + high * mix(0.5, 0.25);
    const at = mark ? wide / 2 : narrow ? 17 : 25;
    const icon = kind === 'fast' && !level ? sinking : icons[kind];
    icon(pen, x + mix(at, (wide - across) / 2 - 8), head, r);
    if (open > 0.4) {
      pen.globalAlpha *= (open - 0.4) / 0.6;
      pen.fillText(word, x + wide / 2 + r + 6, head + size * 0.36);
      pen.globalAlpha = Math.max(0, light);
    }
    if (!mark || open > 0.4) {
      const text =
        kind === 'fast'
          ? 'Slow down'
          : deep
            ? `${String(Math.floor(level))}/${String(rated)} m`
            : `${String(Math.ceil(level * 100))}%`;
      const set = (px: number) => (pen.font = `600 ${String(px)}px Saira, sans-serif`);
      let figure = Math.min(mix(narrow ? 28 : 38, high * 0.56), wide * 0.42);
      set(figure);
      // Three figures of depth and three of the limit are wider than the rest.
      figure *= Math.min(1, (wide - 16) / pen.measureText(text).width);
      set(figure);
      pen.fillText(
        text,
        x + mix(narrow ? 62 : 87, wide / 2),
        y + high * mix(0.5, 0.67) + figure * 0.36,
      );
    }
    pen.globalAlpha = 1;
  }

  dispose(): void {
    this.screen?.dispose();
    this.screen = this.on = null;
  }
}
