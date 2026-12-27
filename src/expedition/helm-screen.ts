import { CanvasTexture, SRGBColorSpace } from 'three';
import { BOOST, QUIET } from './manta';

/** Everything the console shows. */
export interface Readings {
  /** Metres of water over the hull, and what it is rated for. */
  readonly depth: number;
  readonly rated: number;
  /** 0 to 1. */
  readonly charge: number;
  readonly hull: number;
  /** Metres per second. Negative when it goes astern. */
  readonly speed: number;
  /** What the throttle asks for, from -1 past 1 up to `BOOST`, or null without one. */
  readonly throttle?: number | null;
  /** Radians. */
  readonly yaw: number;
  readonly pitch: number;
  readonly roll: number;
  readonly lights: boolean;
  /** How far a scan has got, from 0 to 1, or null on a hull without a scanner. */
  readonly scan: number | null;
  /** Whole seconds since the last swell, from 0 to 11, and whether the wings are riding one. */
  readonly second: number;
  readonly riding: boolean;
  /** A word or two for the state line, and whether it is a warning. */
  readonly state: string;
  readonly alarm: boolean;
}

const WIDE = 420;
const HIGH = 270;
const EVERY = 0.12;
const ink = '#9ff7e4';
const faint = '#2f6f70';
const warn = '#ffb35c';
const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

/** The console's one screen, drawn as needed and never more than a few times a second. */
export class HelmScreen {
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

  draw(dt: number, now: Readings): void {
    this.wait -= dt;
    if (this.wait > 0) return;
    const key = [
      now.depth.toFixed(1),
      now.rated,
      now.charge.toFixed(2),
      now.hull.toFixed(2),
      now.speed.toFixed(1),
      now.throttle?.toFixed(2),
      now.yaw.toFixed(2),
      now.pitch.toFixed(2),
      now.roll.toFixed(2),
      now.lights,
      now.scan?.toFixed(1),
      now.second,
      now.riding,
      now.state,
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
      align = 'left',
    ) => {
      c.font = `600 ${String(size)}px ui-monospace, monospace`;
      c.textAlign = align as CanvasTextAlign;
      c.fillStyle = tint;
      c.fillText(words, x, y);
    };

    // A strip of compass points slides under a fixed mark.
    const heading = ((-now.yaw * 180) / Math.PI + 720) % 360;
    c.save();
    c.beginPath();
    c.rect(14, 8, WIDE - 28, 32);
    c.clip();
    for (let degrees = -90; degrees <= 450; degrees += 15) {
      const x = WIDE / 2 + (degrees - heading) * 2.3;
      if (x < 0 || x > WIDE) continue;
      if (degrees % 45 === 0) text(points[(degrees / 45 + 8) % 8] ?? '', x, 32, 22, ink, 'center');
      else {
        c.fillStyle = faint;
        c.fillRect(x - 1, 20, 2, 12);
      }
    }
    c.restore();
    c.fillStyle = warn;
    c.fillRect(WIDE / 2 - 1.5, 38, 3, 8);

    if (typeof now.throttle === 'number') {
      // Right under the compass. Left of the notch it goes astern, under the first mark right of it
      // the motors are quiet, and past the second they run hotter than they should.
      const [from, none, end] = [16, 96, WIDE - 16];
      const at = (asked: number) =>
        none + (asked < 0 ? asked * (none - from) : (asked / BOOST) * (end - none));
      const [to, full] = [at(now.throttle), at(1)];
      c.fillStyle = '#123238';
      c.fillRect(from, 47, end - from, 8);
      c.fillStyle = ink;
      c.fillRect(Math.min(none, to), 47, Math.abs(Math.min(to, full) - none), 8);
      c.fillStyle = warn;
      if (to > full) c.fillRect(full, 47, to - full, 8);
      c.fillStyle = faint;
      for (const mark of [at(QUIET), full]) c.fillRect(mark - 1, 44, 2, 14);
      c.fillStyle = ink;
      c.fillRect(none - 1.5, 43, 3, 16);
    }

    // Depth, with a column that fills towards the limit.
    const over = now.depth > now.rated - 5;
    const tint = over ? warn : ink;
    text('DEPTH', 16, 74, 17, faint);
    text(String(Math.max(0, Math.round(now.depth))), 14, 126, 56, tint);
    text(`of ${String(Math.round(now.rated))} m`, 16, 150, 18, over ? warn : ink);
    c.strokeStyle = faint;
    c.lineWidth = 2;
    c.strokeRect(118, 62, 16, 150);
    c.fillStyle = tint;
    const share = Math.min(1, Math.max(0, now.depth / now.rated));
    c.fillRect(121, 65, 10, 144 * share);
    text(Math.abs(now.speed).toFixed(1), 16, 192, 26);
    text('m/s', 72, 192, 17, faint);

    // Attitude: a line for level that tilts and slides against a fixed pair of wings.
    c.save();
    c.beginPath();
    c.arc(210, 136, 62, 0, Math.PI * 2);
    c.clip();
    c.fillStyle = '#082229';
    c.fillRect(140, 66, 140, 140);
    c.translate(210, 136);
    c.rotate(now.roll);
    c.translate(0, now.pitch * 62);
    c.fillStyle = '#0f4a52';
    c.fillRect(-90, 0, 180, 160);
    c.fillStyle = ink;
    c.fillRect(-90, -1.5, 180, 3);
    c.fillStyle = faint;
    for (const step of [-2, -1, 1, 2]) c.fillRect(-18, step * 21 - 1, 36, 2);
    c.restore();
    c.fillStyle = warn;
    c.fillRect(166, 134, 28, 4);
    c.fillRect(226, 134, 28, 4);
    c.fillRect(207, 133, 6, 6);

    // Twelve marks round it, one more for each second, and all of them on a swell.
    c.lineWidth = 6;
    for (let mark = 0; mark < 12; mark++) {
      const from = ((mark + 0.12) / 12) * Math.PI * 2 - Math.PI / 2;
      c.strokeStyle = now.riding || mark <= now.second ? ink : '#123238';
      c.beginPath();
      c.arc(210, 136, 69, from, from + (0.76 / 12) * Math.PI * 2);
      c.stroke();
    }

    for (const [i, [name, value]] of (
      [
        ['CELL', now.charge],
        ['HULL', now.hull],
      ] as const
    ).entries()) {
      const y = 74 + i * 62;
      const low = value < 0.25;
      text(name, 292, y, 17, faint);
      text(`${String(Math.ceil(value * 100))}%`, 406, y + 2, 24, low ? warn : ink, 'right');
      for (let cell = 0; cell < 10; cell++) {
        c.fillStyle = cell < value * 10 ? (low ? warn : ink) : '#123238';
        c.fillRect(292 + cell * 11.6, y + 14, 9, 18);
      }
    }
    if (now.scan !== null) {
      const busy = now.scan > 0;
      const words = busy ? `SCAN ${String(Math.round(now.scan * 10) * 10)}%` : 'SCANNER';
      text(words, 406, 190, 17, busy ? warn : ink, 'right');
    }
    text(now.lights ? 'LAMPS ON' : 'LAMPS OFF', 406, 212, 17, now.lights ? ink : faint, 'right');

    c.fillStyle = now.alarm ? warn : '#0b2f36';
    c.fillRect(0, 226, WIDE, HIGH - 226);
    text(now.state.toUpperCase(), WIDE / 2, 256, 24, now.alarm ? '#1b0f02' : ink, 'center');
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
  }
}
