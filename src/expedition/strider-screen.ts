import { CanvasTexture, SRGBColorSpace } from 'three';
import type { Hub } from './strider';

/** Everything the rover's console shows. */
export interface RoverReadings {
  /** Metres per second. */
  readonly speed: number;
  /** Kilometres that the charge would last on ground like this. */
  readonly range: number;
  /** 0 to 1. */
  readonly charge: number;
  readonly hull: number;
  /** Charge gained or lost each second. */
  readonly flow: number;
  /** Radians. */
  readonly heading: number;
  readonly pitch: number;
  readonly roll: number;
  /** The heading that it keeps by itself, or null. */
  readonly course: number | null;
  readonly hubs: readonly Hub[];
  readonly lights: boolean;
  /** A word or two for the state line, and whether it is a warning. */
  readonly state: string;
  readonly alarm: boolean;
  /** The drill, for as long as it is out: each from 0 to 1. */
  readonly drill: {
    readonly strain: number;
    readonly gunk: number;
    /** What is left under it, or null where there is nothing. */
    readonly left: number | null;
  } | null;
}

const WIDE = 420;
const HIGH = 282;
const EVERY = 0.1;
const ink = '#9ff7e4';
const faint = '#2f6f70';
const warn = '#ffb35c';
const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const degrees = (radians: number) => (radians * 180) / Math.PI;

/** The screen between the two columns, drawn as needed and never more than ten times a second. */
export class StriderScreen {
  private readonly canvas = document.createElement('canvas');
  readonly texture: CanvasTexture;
  private wait = 0;
  private last = '';

  constructor() {
    this.canvas.width = WIDE;
    this.canvas.height = HIGH;
    this.texture = new CanvasTexture(this.canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.generateMipmaps = false;
    this.texture.anisotropy = 4;
  }

  draw(dt: number, now: RoverReadings): void {
    this.wait -= dt;
    if (this.wait > 0) return;
    const key = [
      now.speed.toFixed(1),
      now.range.toFixed(1),
      now.charge.toFixed(2),
      now.hull.toFixed(2),
      Math.sign(Math.round(now.flow * 20)),
      now.heading.toFixed(2),
      now.pitch.toFixed(2),
      now.roll.toFixed(2),
      now.course?.toFixed(2),
      now.lights,
      now.state,
      now.drill?.strain.toFixed(2),
      now.drill?.gunk.toFixed(2),
      now.drill?.left,
      ...now.hubs.flatMap(({ lift, down, slip, kind }) => [
        lift.toFixed(2),
        down,
        slip > 0.5,
        kind,
      ]),
    ].join();
    if (key === this.last) return;
    this.last = key;
    this.wait = EVERY;
    const c = this.canvas.getContext('2d');
    if (!c) return;
    c.fillStyle = '#041217';
    c.fillRect(0, 0, WIDE, HIGH);
    const text = (
      words: string,
      x: number,
      y: number,
      size: number,
      tint = ink,
      align: CanvasTextAlign = 'left',
    ) => {
      c.font = `600 ${String(size)}px ui-monospace, monospace`;
      c.textAlign = align;
      c.fillStyle = tint;
      c.fillText(words, x, y);
    };

    // A strip of compass points slides under a fixed mark, with the course on it.
    const heading = (720 - degrees(now.heading)) % 360;
    c.save();
    c.beginPath();
    c.rect(14, 8, WIDE - 28, 32);
    c.clip();
    for (let mark = -90; mark <= 450; mark += 15) {
      const x = WIDE / 2 + (mark - heading) * 2.3;
      if (x < 0 || x > WIDE) continue;
      if (mark % 45 === 0) text(points[(mark / 45 + 8) % 8] ?? '', x, 32, 22, ink, 'center');
      else {
        c.fillStyle = faint;
        c.fillRect(x - 1, 20, 2, 12);
      }
    }
    if (now.course !== null) {
      const off = degrees(
        Math.atan2(Math.sin(now.heading - now.course), Math.cos(now.heading - now.course)),
      );
      const x = Math.max(22, Math.min(WIDE - 22, WIDE / 2 + off * 2.3));
      c.fillStyle = warn;
      c.beginPath();
      c.moveTo(x, 40);
      c.lineTo(x - 9, 24);
      c.lineTo(x + 9, 24);
      c.fill();
    }
    c.restore();
    c.fillStyle = warn;
    c.fillRect(WIDE / 2 - 1.5, 38, 3, 8);

    text(now.speed.toFixed(now.speed < 10 ? 1 : 0), 14, 104, 54);
    text('m/s', 16, 128, 18, faint);
    text('RANGE', 16, 166, 17, faint);
    text(`${now.range.toFixed(1)} km`, 16, 192, 24, now.range < 0.6 ? warn : ink);
    text(now.lights ? 'LAMPS ON' : 'LAMPS OFF', 16, 220, 17, now.lights ? ink : faint);

    if (now.drill) this.bore(c, text, now.drill);
    else {
      // Six wheels from above: how far each is pushed up, what it stands on and whether it holds.
      const [mx, my] = [204, 134];
      c.strokeStyle = faint;
      c.lineWidth = 2;
      c.strokeRect(mx - 22, my - 62, 44, 124);
      c.beginPath();
      c.moveTo(mx, my - 74);
      c.lineTo(mx - 9, my - 62);
      c.lineTo(mx + 9, my - 62);
      c.closePath();
      c.stroke();
      for (const { x, z, lift, steer, down, slip } of now.hubs) {
        c.save();
        c.translate(mx + Math.sign(x) * 40, my + z * 25);
        c.rotate(steer);
        const spinning = slip > 0.5;
        c.fillStyle = down ? (spinning ? warn : ink) : '#123238';
        c.fillRect(-7, -17, 14, 34);
        c.restore();
        c.fillStyle = faint;
        c.fillRect(mx + Math.sign(x) * 58 - 2, my + z * 25 - 15, 4, 30);
        c.fillStyle = down ? ink : warn;
        c.fillRect(mx + Math.sign(x) * 58 - 5, my + z * 25 - 2 - (lift / 0.28) * 15, 10, 4);
      }
      const under = now.hubs.find(({ down }) => down)?.kind;
      text((under ?? 'off the ground').toUpperCase(), mx, 220, 17, faint, 'center');
    }

    // How far it leans, forward and to the side.
    for (const [i, [name, angle]] of (
      [
        ['GRADE', now.pitch],
        ['LEAN', now.roll],
      ] as const
    ).entries()) {
      const y = 62 + i * 34;
      const steep = Math.abs(angle) > 0.42;
      text(name, 292, y + 14, 17, faint);
      text(
        `${String(Math.round(Math.abs(degrees(angle))))}°`,
        406,
        y + 16,
        24,
        steep ? warn : ink,
        'right',
      );
    }
    for (const [i, [name, value]] of (
      [
        ['CELL', now.charge],
        ['FRAME', now.hull],
      ] as const
    ).entries()) {
      const y = 146 + i * 42;
      const low = value < 0.25;
      text(name, 292, y, 17, faint);
      text(`${String(Math.ceil(value * 100))}%`, 406, y + 2, 22, low ? warn : ink, 'right');
      for (let cell = 0; cell < 10; cell++) {
        c.fillStyle = cell < value * 10 ? (low ? warn : ink) : '#123238';
        c.fillRect(292 + cell * 11.6, y + 9, 9, 14);
      }
    }
    if (now.flow > 0.005) text('+', 278, 146, 22, ink, 'center');

    c.fillStyle = now.alarm ? warn : '#0b2f36';
    c.fillRect(0, 238, WIDE, HIGH - 238);
    text(now.state.toUpperCase(), WIDE / 2, 268, 24, now.alarm ? '#1b0f02' : ink, 'center');
    this.texture.needsUpdate = true;
  }

  /** Three gauges where the wheels were: how hard it turns, what sticks to it, and what is left. */
  private bore(
    c: CanvasRenderingContext2D,
    text: (words: string, x: number, y: number, size: number, tint?: string) => void,
    { strain, gunk, left }: NonNullable<RoverReadings['drill']>,
  ): void {
    for (const [i, [name, value, high]] of (
      [
        ['STRAIN', strain, 0.75],
        ['GUNK', gunk, 0.7],
        ['LODE', left ?? 0, 2],
      ] as const
    ).entries()) {
      const x = 156 + i * 42;
      const tint = value > high ? warn : ink;
      c.strokeStyle = faint;
      c.lineWidth = 2;
      c.strokeRect(x, 66, 24, 130);
      const tall = 124 * Math.min(1, value);
      c.fillStyle = tint;
      c.fillRect(x + 3, 69 + 124 - tall, 18, tall);
      if (high < 1) {
        // From here on it is time to let go.
        c.fillStyle = warn;
        c.fillRect(x - 5, 69 + 124 * (1 - high), 5, 3);
      }
      text(name, x - 6, 216, 11, faint);
    }
  }

  dispose(): void {
    this.texture.dispose();
  }
}
