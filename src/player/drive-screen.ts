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
const ALARM = '#ff7d55';
const [WIDE, HIGH] = [480, 270];
const EDGE = 26;
/** A warning in the corner. */
const CHIP = { wide: 132, high: 52, gap: 8, edge: 12 };
/** Redraws a second while somebody only turns. */
const RATE = 20;

const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;
export type Trouble = 'air' | 'health';
const names: Record<Trouble, string> = { air: 'Oxygen', health: 'Health' };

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
}

/** Left, top, width and height on the screen. */
type Box = readonly [x: number, y: number, wide: number, high: number];

interface Warning {
  readonly kind: Trouble;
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

  get list(): readonly Warning[] {
    return this.all;
  }

  /** `dt` is the time that somebody could see it for. */
  update(dt: number, still: boolean, air: DriveReading['air'], health: number): void {
    const again = this.hurt.passed(health);
    const hurt = this.all.some(({ kind, solved }) => kind === 'health' && !solved);
    this.set('air', air.low, air.level, false);
    this.set('health', health <= HURT[0] + (hurt ? HEALED : 0), health, again);
    for (const warning of this.all) {
      warning.seen += dt;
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

  /** Two that are large at once share the screen, and one leaves room for another in the corner. */
  private place(dt: number, still: boolean): void {
    const large = this.all.filter(({ seen }) => seen < LARGE);
    const small = this.all.filter(({ seen }) => seen >= LARGE);
    const top = small.length ? CHIP.edge + CHIP.high + CHIP.gap : 8;
    const wide = (WIDE - 16 - CHIP.gap * (large.length - 1)) / Math.max(1, large.length);
    for (const warning of this.all) {
      const n = large.indexOf(warning);
      const goal: Box =
        n >= 0
          ? [8 + n * (wide + CHIP.gap), top, wide, HIGH - 8 - top]
          : [
              WIDE - CHIP.edge - CHIP.wide - small.indexOf(warning) * (CHIP.wide + CHIP.gap),
              ...([CHIP.edge, CHIP.wide, CHIP.high] as const),
            ];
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

function heart(pen: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  pen.beginPath();
  pen.moveTo(x, y + r * 0.95);
  pen.bezierCurveTo(x - r * 1.7, y - r * 0.15, x - r * 0.75, y - r * 1.35, x, y - r * 0.4);
  pen.bezierCurveTo(x + r * 0.75, y - r * 1.35, x + r * 1.7, y - r * 0.15, x, y + r * 0.95);
  pen.fill();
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

/** The glass on the back of a drive: charge, depth and direction, and whatever is running out. */
export class DriveScreen {
  /** Made for the first drive that has a place for it. */
  private screen: Screen | null = null;
  readonly warnings = new Warnings();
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
    this.warnings.update(seen ? dt : 0, still, view.air, view.health);
    if (!seen || (now - this.drawn < 1 / RATE && now >= this.drawn)) return;
    this.drawn = now;
    this.draw(view, charge);
  }

  private draw({ now, still, bearing, depth }: DriveReading, charge: number): void {
    const list = this.warnings.list;
    const turn = ((((bearing * 180) / Math.PI) % 360) + 360) % 360;
    const heading = Math.round(turn) % 360;
    const metres = String(Math.max(0, Math.floor(depth)));
    const percent = Math.ceil(charge * 100);
    const large = list.some(({ seen }) => seen < LARGE);
    const beat = large && !still ? Math.round(now * RATE) : 0;
    const key = [
      ...[heading, metres, percent, beat],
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
        this.warn(pen, warning, beat);
    });
  }

  private warn(
    pen: CanvasRenderingContext2D,
    { kind, level, light, box }: Warning,
    beat: number,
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
    const r = mix(14, size * 0.42);
    const head = y + high * mix(0.5, 0.25);
    (kind === 'air' ? bubbles : heart)(pen, x + mix(25, (wide - across) / 2 - 8), head, r);
    if (open > 0.4) {
      pen.globalAlpha *= (open - 0.4) / 0.6;
      pen.fillText(word, x + wide / 2 + r + 6, head + size * 0.36);
      pen.globalAlpha = Math.max(0, light);
    }
    const figure = Math.min(mix(38, high * 0.56), wide * 0.42);
    pen.font = `600 ${String(figure)}px Saira, sans-serif`;
    pen.fillText(
      `${String(Math.ceil(level * 100))}%`,
      x + mix(87, wide / 2),
      y + high * mix(0.5, 0.67) + figure * 0.36,
    );
    pen.globalAlpha = 1;
  }

  dispose(): void {
    this.screen?.dispose();
    this.screen = this.on = null;
  }
}
