import { DataTexture, LinearFilter, RepeatWrapping, RGBAFormat } from 'three';
import {
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
  type Vec2,
  type Vec3,
} from '../contracts';
import { WORN_SPAN, wornMap } from '../core/worn';
import { CELL, keyOf, paved, SIDE, SQUARE, WornGround, type Patch } from './worn-ground';

const { cos, exp, floor, hypot, min, round, sin } = Math;

/** Metres of a walk from one place that is pressed on to the next. Further is no walk any more. */
const STRIDE = 0.4;
const LEAP = 2.5;
/** Metres to either side of a boot, and what one step takes: about ten walks make a clear path. */
const [FOOT, TREADS] = [0.75, 0.055];
/** The same for the wheels on one side, which weigh far more and never step aside. */
const [WHEEL, ROLLS] = [0.55, 0.16];
/** How much faster somebody walks on a path that is as good as it gets. */
export const EASIER = 0.15;
const down: Vec3 = [0, -1, 0];
const GROUND = ['static', 'terrain'] as const;
/** Metres over the sea below which the waves smooth everything out again. */
const SHORE = 0.8;
/** How much sky there is over ground that counts as land. In caves nothing of it is seen. */
const OPEN = 0.3;
/** Seconds between two squares that are given time to grow over. */
const TENDS = 0.25;
const TEXELS = WORN_SPAN / CELL;
/** Squares along one side of the map. */
const ACROSS = WORN_SPAN / SQUARE;
/** So many pieces of rows are sent by themselves. More than that, and all of it goes at once. */
const PIECES = 96;

/** The two lines that something on wheels leaves. */
export interface Wheels {
  readonly at: Vec3;
  /** Which way it faces. */
  readonly heading: number;
  /** Metres from its middle to the wheels on either side. */
  readonly half: number;
}
interface Options {
  /** The feet of the explorer, for as long as those are what moves them. */
  readonly feet: () => Vec3 | null;
  /** Something heavy on wheels, near by. */
  readonly wheels: () => Wheels | null;
  /** Metres of running water over the ground there. */
  readonly wading?: (feet: Vec3) => number;
}

/**
 * Paths, made by nothing but walking the same way again and again. What grows there leans over, then
 * lies flat, and in the end there is bare ground, on which one gets on a little faster. Anything
 * heavy on wheels leaves two of them. Whatever nobody uses grows over again.
 */
export class WornPaths implements GameSystem {
  readonly id = 'worn-paths';
  readonly order = SYSTEM_ORDER.world + 6;
  readonly ground = new WornGround();
  /** How much faster they get on where they are now. 1 is no faster. */
  pace = 1;
  /** How good the path is under their feet, from 0 to 1. */
  under = 0;
  private services: GameServices | null = null;
  private readonly pixels = new Uint8Array(TEXELS * TEXELS * 4);
  private readonly map = new DataTexture(this.pixels, TEXELS, TEXELS, RGBAFormat);
  /** Which square each part of the map shows now. */
  private readonly shows = new Int32Array(ACROSS * ACROSS).fill(-1);
  private middle: Vec2 | null = null;
  /** The graphics card has all of it, so that from now on pieces will do. */
  private sent = false;
  private last: Vec3 | null = null;
  private rolled: Vec3 | null = null;
  private tendIn = 0;
  private readonly off: Unsubscribe[] = [];

  constructor(private readonly options: Options) {}

  init(services: GameServices): void {
    this.services = services;
    const { map, ground } = this;
    map.name = 'worn-ground';
    map.wrapS = map.wrapT = RepeatWrapping;
    map.magFilter = map.minFilter = LinearFilter;
    map.onUpdate = () => {
      this.sent = true;
    };
    map.needsUpdate = true;
    wornMap.value = map;
    ground.renewed = () => {
      this.shows.fill(-1);
      this.middle = this.last = this.rolled = null;
      this.pace = 1;
      this.under = 0;
    };
    this.off.push(
      services.bus.on('debug:teleport-requested', () => {
        this.last = this.rolled = null;
      }),
    );
  }

  update(dt: number): void {
    const { services, ground } = this;
    if (!services) return;
    const { camera } = services.render;
    if (!services.clock.paused) {
      const now = services.clock.elapsed;
      this.walk(services, now, dt);
      this.roll(services, now);
      this.tendIn -= dt;
      if (this.tendIn <= 0) {
        this.tendIn = TENDS;
        const one = ground.regrow(now);
        if (one) this.show(one.i, one.j);
      }
    }
    this.follow(camera.position.x, camera.position.z);
  }

  /** Bare land under the open sky, and nothing that was built on it. */
  private holds({ world, physics }: GameServices, [x, y, z]: Vec3): boolean {
    if (y < SHORE || (this.options.wading?.([x, y, z]) ?? 0) > 0.03) return false;
    const land = world.groundAt?.(x, z, y + 0.5);
    if (!land || land.open < OPEN || land.up < 0.62 || y - land.y > 0.6) return false;
    // A roof over it is land as well, and that would be worn instead.
    if ((world.heightAt(x, z) ?? y) > y + 1) return false;
    return physics.raycast([x, y + 0.5, z], down, 1.2, GROUND)?.group === 'terrain';
  }

  private walk(services: GameServices, now: number, dt: number): void {
    const { ground, last } = this;
    const feet = this.options.feet();
    if (!feet) this.last = null;
    else if (!last) this.last = [...feet];
    else {
      const [x, z] = [feet[0] - last[0], feet[2] - last[2]];
      const far = hypot(x, z);
      if (far > STRIDE) {
        this.last = [...feet];
        if (far < LEAP && this.holds(services, feet)) {
          const [px, pz] = ground.drawn(feet[0], feet[2], x, z);
          this.repaint(ground.press(px, pz, FOOT, TREADS * min(2, far / STRIDE), now));
        }
      }
    }
    // A jump is over before they have lost much of what they had.
    if (!feet) this.under *= exp(-0.8 * dt);
    else this.under = feet[1] < SHORE ? 0 : paved(ground.at(feet[0], feet[2]));
    this.pace += (1 + EASIER * this.under - this.pace) * (1 - exp(-3 * dt));
  }

  private roll(services: GameServices, now: number): void {
    const { rolled, ground } = this;
    const wheels = this.options.wheels();
    if (!wheels) {
      this.rolled = null;
      return;
    }
    const { at, heading, half } = wheels;
    if (!rolled) {
      this.rolled = [...at];
      return;
    }
    const far = hypot(at[0] - rolled[0], at[2] - rolled[2]);
    if (far < STRIDE) return;
    this.rolled = [...at];
    if (far > LEAP) return;
    for (const side of [-half, half]) {
      const [x, z] = [at[0] + cos(heading) * side, at[2] - sin(heading) * side];
      const y = services.world.heightAt(x, z, at[1] + 2);
      if (y === null || !this.holds(services, [x, y, z])) continue;
      this.repaint(ground.press(x, z, WHEEL, ROLLS * min(2, far / STRIDE), now));
    }
  }

  /** Keep the map round the eye. It begins again from the other side, so most of it stays. */
  private follow(x: number, z: number): void {
    const [ci, cj] = [round(x / SQUARE), round(z / SQUARE)];
    const { middle, shows, ground } = this;
    if (middle?.[0] === ci && middle[1] === cj) return;
    this.middle = [ci, cj];
    for (let j = cj - ACROSS / 2; j < cj + ACROSS / 2; j++)
      for (let i = ci - ACROSS / 2; i < ci + ACROSS / 2; i++) {
        const slot = part(j) * ACROSS + part(i);
        const key = keyOf(i, j);
        const before = shows[slot] ?? -1;
        if (before === key) continue;
        shows[slot] = key;
        // What was never worn, in the place of what was not either, is the same picture.
        if (before === -1 || ground.squares.has(key) || this.marked.delete(slot)) this.show(i, j);
      }
  }
  /** Parts of the map with anything on them. */
  private readonly marked = new Set<number>();

  /** Draw one square again, if the map shows it. */
  private show(i: number, j: number): void {
    this.repaint({ from: [i * SIDE, j * SIDE], to: [(i + 1) * SIDE - 1, (j + 1) * SIDE - 1] });
  }

  private repaint({ from: [c0, r0], to: [c1, r1] }: Patch): void {
    const { pixels, map, ground, shows, marked } = this;
    let changed = false;
    for (let r = r0; r <= r1; r++) {
      const row = (((r % TEXELS) + TEXELS) % TEXELS) * TEXELS;
      const j = floor(r / SIDE);
      let [first, last] = [-1, -1];
      for (let c = c0; c <= c1; c++) {
        const i = floor(c / SIDE);
        const slot = part(j) * ACROSS + part(i);
        if (shows[slot] !== keyOf(i, j)) continue;
        const u = ((c % TEXELS) + TEXELS) % TEXELS;
        // A piece may not go past the end of a row.
        if (u === 0 && first >= 0) {
          this.send(row + first, row + last);
          first = -1;
        }
        const next = round(min(1, ground.cell(c, r)) * 255);
        const n = (row + u) * 4;
        if (next) marked.add(slot);
        if (pixels[n] === next) continue;
        pixels[n] = next;
        if (first < 0) first = u;
        last = u;
      }
      if (first >= 0) {
        changed = true;
        this.send(row + first, row + last);
      }
    }
    if (changed) map.needsUpdate = true;
  }

  private send(first: number, last: number): void {
    const { map } = this;
    if (!this.sent) return;
    if (map.updateRanges.length < PIECES) map.addUpdateRange(first * 4, (last - first + 1) * 4);
    else {
      // Without any pieces all of it is sent, and until then there is no use in more of them.
      map.clearUpdateRanges();
      this.sent = false;
    }
  }

  /** Some clear path that comes no nearer to `eye` than that, or null. Its nearest end is the last. */
  stretch(eye: Vec3, near: number, far: number): readonly Vec2[] | null {
    const found: Vec2[][] = [];
    const off = ([x, z]: Vec2) => hypot(x - eye[0], z - eye[2]);
    for (const one of this.ground.squares.values()) {
      const away = off([(one.i + 0.5) * SQUARE, (one.j + 0.5) * SQUARE]);
      if (away < near || away > far) continue;
      const crown = this.ground.crown(one, 0.62);
      const way = crown && this.ground.way(...crown, 14, 0.5).filter((at) => off(at) > near);
      if (way && way.length > 14) found.push(way);
    }
    const way = found[floor(Math.random() * found.length)];
    const [first, last] = [way?.[0], way?.at(-1)];
    if (!way || !first || !last) return null;
    return off(first) < off(last) ? way.reverse() : way;
  }

  dispose(): void {
    for (const off of this.off) off();
    this.map.dispose();
  }
}

/** Where a square lies on the map that begins again. */
const part = (n: number) => ((n % ACROSS) + ACROSS) % ACROSS;
