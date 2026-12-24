import { CanvasTexture, SRGBColorSpace } from 'three';
import type { Atlas } from './atlas';

/** Everything that the suit's console shows, over what it can see of the suit itself. */
export interface AtlasReadings {
  /** Metres per second. */
  readonly speed: number;
  /** Metres of water over the sphere, and what the sphere is built for. */
  readonly depth: number;
  readonly rated: number;
  /** 0 to 1. */
  readonly charge: number;
  readonly hull: number;
  /** Radians. 0 is north, along -Z, and positive turns left. */
  readonly heading: number;
  /** A word or two for the state line, and whether it is a warning. */
  readonly mode: string;
  readonly alarm: boolean;
}

const WIDE = 420;
const HIGH = 278;
const EVERY = 0.1;
const ink = '#9ff7e4';
const faint = '#2f6f70';
const dim = '#123238';
const warn = '#ffb35c';
const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const degrees = (radians: number) => (radians * 180) / Math.PI;

/** The screen under the window, drawn as needed and never more than ten times a second. */
export class AtlasScreen {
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

  draw(dt: number, now: AtlasReadings, suit: Atlas): void {
    this.wait -= dt;
    if (this.wait > 0) return;
    const limbs = [...suit.legs, ...suit.arms];
    const key = [
      now.speed.toFixed(1),
      Math.round(now.depth),
      now.rated,
      now.charge.toFixed(2),
      now.hull.toFixed(2),
      now.heading.toFixed(2),
      now.mode,
      now.alarm,
      suit.reserve.toFixed(1),
      suit.jets.toFixed(1),
      ...limbs.flatMap(({ down, press, task }) => [down, press.toFixed(1), task]),
    ].join();
    if (key === this.last) return;
    this.last = key;
    this.wait = EVERY;
    const c = this.canvas.getContext('2d');
    if (!c) return;
    c.fillStyle = '#041217';
    c.fillRect(0, 0, WIDE, HIGH);
    this.compass(c, now.heading);
    this.water(c, now);
    this.figure(c, suit);
    this.stores(c, now, suit);
    c.fillStyle = now.alarm ? warn : '#0b2f36';
    c.fillRect(0, 236, WIDE, HIGH - 236);
    const state = now.alarm ? '#1b0f02' : ink;
    this.text(c, now.mode.toUpperCase(), WIDE / 2, 266, 24, state, 'center');
    this.texture.needsUpdate = true;
  }

  private text(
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

  /** A strip of compass points slides under a fixed mark. */
  private compass(c: CanvasRenderingContext2D, turned: number): void {
    const heading = (720 - degrees(turned)) % 360;
    c.save();
    c.beginPath();
    c.rect(14, 8, WIDE - 28, 32);
    c.clip();
    for (let mark = -90; mark <= 450; mark += 15) {
      const x = WIDE / 2 + (mark - heading) * 2.3;
      if (x < 0 || x > WIDE) continue;
      if (mark % 45 === 0)
        this.text(c, points[(mark / 45 + 8) % 8] ?? '', x, 32, 22, ink, 'center');
      else {
        c.fillStyle = faint;
        c.fillRect(x - 1, 20, 2, 12);
      }
    }
    c.restore();
    c.fillStyle = warn;
    c.fillRect(WIDE / 2 - 1.5, 38, 3, 8);
  }

  /** How deep it is, against what the sphere was built for. */
  private water(c: CanvasRenderingContext2D, { depth, rated, speed }: AtlasReadings): void {
    const share = Math.max(0, Math.min(1.1, depth / Math.max(1, rated)));
    const tint = share > 0.92 ? warn : ink;
    this.text(c, 'DEPTH', 16, 70, 17, faint);
    this.text(c, String(Math.max(0, Math.round(depth))), 14, 118, 50, tint);
    this.text(c, `of ${String(Math.round(rated))} m`, 16, 142, 18, faint);
    c.fillStyle = dim;
    c.fillRect(16, 154, 118, 10);
    c.fillStyle = tint;
    c.fillRect(16, 154, 118 * Math.min(1, share), 10);
    c.fillStyle = warn;
    c.fillRect(16 + 118 * 0.92, 150, 3, 18);
    this.text(c, 'PACE', 16, 198, 17, faint);
    this.text(c, speed.toFixed(1), 16, 224, 24);
    this.text(c, 'm/s', 72, 224, 17, faint);
  }

  /** The suit from in front: what each limb stands on, holds, or is busy with. */
  private figure(c: CanvasRenderingContext2D, suit: Atlas): void {
    const x = WIDE / 2 + 2;
    c.strokeStyle = faint;
    c.lineWidth = 2.5;
    c.beginPath();
    c.arc(x, 98, 23, 0, Math.PI * 2);
    c.stroke();
    c.strokeRect(x - 13, 88, 26, 15);
    c.strokeRect(x - 15, 126, 30, 11);
    for (const { side, down, press, task } of suit.legs) {
      const lift = down ? 0 : 13;
      c.strokeStyle = faint;
      c.beginPath();
      c.moveTo(x + side * 13, 137);
      c.lineTo(x + side * 21, 164 - lift * 0.6);
      c.lineTo(x + side * 19, 196 - lift);
      c.stroke();
      c.fillStyle = down ? (press > 1.2 ? warn : ink) : dim;
      c.fillRect(x + side * 19 - 12, 197 - lift, 24, 8);
      if (task === 'stand') {
        c.fillStyle = faint;
        c.fillRect(x + side * 19 - 14, 209, 28 * Math.min(1, press), 3);
      }
    }
    for (const { side, down, press, task } of suit.arms) {
      const busy = task === 'work' || task === 'grasp';
      const high = task === 'hold' || task === 'reach' ? -40 : busy ? 0 : 30;
      c.strokeStyle = faint;
      c.beginPath();
      c.moveTo(x + side * 25, 90);
      c.lineTo(x + side * 45, 106 + high * 0.2);
      c.lineTo(x + side * 46, 118 + high);
      c.stroke();
      c.fillStyle = busy ? (press > 0.5 ? warn : ink) : down ? ink : dim;
      c.fillRect(x + side * 46 - 7, 116 + high, 14, 14);
    }
  }

  private stores(c: CanvasRenderingContext2D, now: AtlasReadings, suit: Atlas): void {
    for (const [i, [name, value]] of (
      [
        ['CELL', now.charge],
        ['FRAME', now.hull],
        ['JETS', suit.depth > 0 ? now.charge : suit.reserve],
      ] as const
    ).entries()) {
      const y = 70 + i * 54;
      const low = value < 0.25;
      this.text(c, name, 292, y, 17, faint);
      const words =
        i === 2 ? (suit.jets > 0.05 ? 'LIT' : '') : `${String(Math.ceil(value * 100))}%`;
      this.text(c, words, 406, y + 2, 22, low || i === 2 ? warn : ink, 'right');
      for (let cell = 0; cell < 10; cell++) {
        c.fillStyle = cell < value * 10 ? (low ? warn : ink) : dim;
        c.fillRect(292 + cell * 11.6, y + 10, 9, 14);
      }
    }
  }

  dispose(): void {
    this.texture.dispose();
  }
}
