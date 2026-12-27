import {
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  DynamicDrawUsage,
  LinearFilter,
  Mesh,
  RedFormat,
  Vector3,
} from 'three';
import {
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type RaycastHit,
  type Vec3,
} from '../../contracts';
import { waving } from '../glow';
import { film } from '../sounding/film';
import { around, keeps, leaned, old } from './plan';
import { Prints, type Print } from './prints';
import { OLD, oldPads, ownPads, press, TILE, type Digit } from './shape';

export { Prints } from './prints';
export type { Print } from './prints';
export type { Digit } from './shape';

const { abs, floor, hypot, min } = Math;

/** Metres from which a hand on a wall is laid out, and past which it is given up again. */
const NEAR = 26;
const GONE = 32;
/** So many are laid out at once, over so many points of rock each. */
const ROOM = 192;
const [ACROSS, UP] = [7, 9];
const POINTS = ACROSS * UP;
/** Pictures in one row and in all. The first ones are of the old hands. */
const [COLUMNS, ROWS] = [12, 12];
const TILES = COLUMNS * ROWS;
/**
 * Hands are seen through a longer lens than the world is, so one that lies on a wall looks larger
 * than it is. What it leaves has to be as large as it looked.
 */
const OWN = 1.2;
/** Seconds for which a hand lies there before it leaves anything, and until it has left all it can. */
const TAKES = 0.9;
const FULL = 7;
/** Clear of the rock, in metres. */
const OFF = 0.004;
/** Metres that the glove lies further from its thumb than the point where the hand rests. */
const ASIDE = 0.016;
/** Seconds between two looks at which are near. */
const LOOKS = 0.5;
/** Seconds by which those old hands are behind. They have had nothing to keep time by. */
const LATE = 1.1;

/** A palm on something, as the hands know it. */
export interface Laid {
  readonly at: Vector3;
  readonly normal: Vector3;
  /** Along the wall, the way that the fingers point. */
  readonly points: Vector3;
  readonly bends: readonly number[];
  readonly side: -1 | 1;
  readonly kind: 'lies' | 'trails' | 'stops';
  readonly held: boolean;
  readonly landed: boolean;
  /** It is rock, and nothing that somebody built. */
  readonly rough: boolean;
}
interface Options {
  readonly palms: () => readonly Laid[];
  readonly digits: readonly Digit[];
}

/** One that is laid out on the rock now. */
interface Shown {
  readonly slot: number;
  /** Its picture, if that is nobody else's. */
  readonly tile: number | null;
}
interface Resting {
  time: number;
  print: Print | null;
  born: number;
}

const [right, spot, nose] = [new Vector3(), new Vector3(), new Vector3()];

/**
 * Hands that stay on a wall. Where a thin film grows that shines by itself, it goes on shining in
 * the shape of whatever warm thing lay on it: the hand of whoever plays, for as long as the game
 * lasts, and those of the ones who went down before. Nothing says so anywhere.
 */
export class HandPrints implements GameSystem {
  readonly id = 'hand-prints';
  readonly order = SYSTEM_ORDER.world + 7;
  readonly prints = new Prints();
  private services: GameServices | null = null;
  private mesh: Mesh | null = null;
  private readonly at = new BufferAttribute(new Float32Array(ROOM * POINTS * 3), 3);
  private readonly picture = new BufferAttribute(new Float32Array(ROOM * POINTS * 2), 2);
  /** How well the rock was touched there, when that was, how much is left of it, and how late it is. */
  private readonly own = new BufferAttribute(new Float32Array(ROOM * POINTS * 4), 4);
  private readonly pixels = new Uint8Array(TILES * TILE.across * TILE.up);
  private readonly map = new DataTexture(
    this.pixels,
    COLUMNS * TILE.across,
    ROWS * TILE.up,
    RedFormat,
  );
  private readonly now = { value: 0 };
  private readonly shown = new Map<object, Shown>();
  private readonly slots = Array.from({ length: ROOM }, (_, i) => ROOM - 1 - i);
  private readonly tiles = Array.from({ length: TILES - OLD }, (_, i) => TILES - 1 - i);
  /** When a hand came off a wall in this session. The others have long been there. */
  private readonly born = new WeakMap<Print, number>();
  /** Where the old ones came to lie, once the rock there was solid. Null for one that found none. */
  private readonly found = new Map<number, Print | null>();
  private readonly resting: readonly [Resting, Resting] = [
    { time: 0, print: null, born: 0 },
    { time: 0, print: null, born: 0 },
  ];
  private queue: { readonly key: object; readonly far: number }[] = [];
  private version = -1;
  private lookIn = 0;

  constructor(private readonly options: Options) {}

  /** Hands that are laid out now. */
  get near(): number {
    return this.shown.size;
  }

  init(services: GameServices): void {
    this.services = services;
    const { map } = this;
    // These are few, and drawing them takes longer than a frame has.
    for (let n = 0; n < OLD; n++) this.draw(n, oldPads(n), 1.04);
    map.magFilter = map.minFilter = LinearFilter;
    map.unpackAlignment = 1;
    map.needsUpdate = true;
    const geometry = new BufferGeometry();
    for (const [name, attribute] of [
      ['position', this.at],
      ['picture', this.picture],
      ['own', this.own],
    ] as const)
      geometry.setAttribute(name, attribute.setUsage(DynamicDrawUsage));
    const faces: number[] = [];
    for (let n = 0; n < ROOM; n++)
      for (let j = 0; j < UP - 1; j++)
        for (let i = 0; i < ACROSS - 1; i++) {
          const a = n * POINTS + j * ACROSS + i;
          faces.push(a, a + 1, a + ACROSS, a + 1, a + ACROSS + 1, a + ACROSS);
        }
    geometry.setIndex(faces);
    const material = film({
      name: 'hand-prints',
      head: `${waving.head}
        varying vec2 onPicture;
        varying vec4 mark;
        uniform sampler2D hands;
        uniform float now;`,
      points: 'attribute vec2 picture;\nattribute vec4 own;',
      move: 'onPicture = picture;\nmark = own;',
      uniforms: { ...waving.uniforms, hands: { value: map }, now: this.now },
      added: true,
      shines: true,
      near: 0.3,
      shade: SHADE,
    });
    material.polygonOffset = true;
    material.polygonOffsetFactor = material.polygonOffsetUnits = -2;
    const mesh = (this.mesh = new Mesh(geometry, material));
    mesh.name = 'hand-prints';
    // It is spread over all that is near, and there is none of it anywhere else.
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = 2;
    services.render.add(mesh, 'effects');
  }

  update(dt: number): void {
    const { services, mesh } = this;
    if (!services || !mesh || services.clock.paused || dt <= 0) return;
    this.now.value = services.clock.elapsed;
    this.feel(dt, services);
    this.lookIn -= dt;
    if (this.lookIn <= 0 || this.version !== this.prints.version) {
      this.lookIn = LOOKS;
      this.sort(services);
    }
    // One at a time, because the rock has to be felt under all of it.
    const next = this.queue.shift();
    if (next) this.lay(next.key, services);
    mesh.visible = this.shown.size > 0;
  }

  /** A hand that rests on rock with something growing on it begins to leave its shape there. */
  private feel(dt: number, { clock, world }: GameServices): void {
    const palms = this.options.palms();
    for (const [i, rest] of this.resting.entries()) {
      const palm = palms[i];
      if (!palm || !palm.held || !palm.landed || !palm.rough || palm.kind === 'trails') {
        // It has been taken away, and now it is known for how long it lay there.
        const { print, time } = rest;
        if (print) {
          const { list } = this.prints;
          const n = list.lastIndexOf(print);
          const kept = { ...print, warm: warmth(time) };
          if (n >= 0) {
            list[n] = kept;
            this.born.set(kept, rest.born);
            const shown = this.shown.get(print);
            this.shown.delete(print);
            if (shown) {
              this.shown.set(kept, shown);
              this.leave(shown.slot, kept);
            }
          }
        }
        rest.print = null;
        rest.time = 0;
        continue;
      }
      rest.time += dt;
      if (rest.print || rest.time < TAKES) continue;
      const at = palm.at.toArray();
      if (!keeps(at, world)) {
        rest.time = -Infinity;
        continue;
      }
      const [a = 0, b = 0, c = 0, d = 0] = palm.bends;
      rest.print = {
        at,
        normal: palm.normal.toArray(),
        up: palm.points.toArray(),
        side: palm.side,
        bends: [a, b, c, d],
        warm: 1,
      };
      rest.born = clock.elapsed;
      this.born.set(rest.print, rest.born);
      this.prints.add(rest.print);
    }
  }

  /** Which of them are near enough to be seen, and which are not any more. */
  private sort({ render, world }: GameServices): void {
    const { shown, prints } = this;
    const { x, y, z } = render.camera.position;
    const away = ([a, b, c]: Vec3) => hypot(a - x, b - y, c - z);
    const all: { key: object; far: number }[] = [];
    for (const print of prints.list) all.push({ key: print, far: away(print.at) });
    if (away(around.at) < around.r + NEAR)
      for (const one of old) all.push({ key: one, far: away(one.from) });
    const near = all.filter(({ far }) => far < GONE).sort((a, b) => a.far - b.far);
    const kept = new Set(near.slice(0, ROOM).map(({ key }) => key));
    let gone = false;
    for (const [key, { slot, tile }] of shown) {
      if (kept.has(key)) continue;
      this.slots.push(slot);
      if (tile !== null) this.tiles.push(tile);
      this.own.array.fill(0, slot * POINTS * 4, (slot + 1) * POINTS * 4);
      // All in one point, there is nothing of it to draw.
      this.at.array.fill(0, slot * POINTS * 3, (slot + 1) * POINTS * 3);
      shown.delete(key);
      gone = true;
    }
    if (gone) this.at.needsUpdate = this.own.needsUpdate = true;
    this.version = prints.version;
    this.queue = near
      .slice(0, ROOM)
      .filter(({ key, far }) => far < NEAR && !shown.has(key))
      // A ray goes through rock that is not there yet.
      .filter(({ key }) => {
        const [px, , pz] = 'from' in key ? (key as (typeof old)[number]).from : (key as Print).at;
        return world.firmAt?.(px, pz) !== false;
      });
  }

  private ray(from: Vector3, way: Vec3, metres: number): RaycastHit | null {
    return (
      this.services?.physics.raycast([from.x, from.y, from.z], way, metres, ['terrain']) ?? null
    );
  }

  /** Where one of those who went before put their hand, on the rock as it is. */
  private seek(n: number): Print | null {
    const known = this.found.get(n);
    if (known !== undefined) return known;
    const one = old[n];
    if (!one) return null;
    const hit = this.ray(spot.fromArray(one.from), one.way, 6);
    let print: Print | null = null;
    if (hit && abs(hit.normal[1]) < 0.62) {
      const [x, y, z] = hit.normal;
      const flat = hypot(x, z);
      const up = leaned(
        [(-x * y) / flat, flat, (-z * y) / flat],
        [z / flat, 0, -x / flat],
        one.lean,
      );
      print = { at: hit.point, normal: hit.normal, up, side: 1, bends: [0, 0, 0, 0], warm: 1 };
    }
    this.found.set(n, print);
    return print;
  }

  /** Lay one of them over every bulge that is under it. */
  private lay(key: object, { world }: GameServices): void {
    const { prints, shown, at, own, picture, slots, tiles } = this;
    const n = 'from' in key ? old.indexOf(key as (typeof old)[number]) : -1;
    const print = n >= 0 ? this.seek(n) : (key as Print);
    if (!print || shown.has(key) || (n < 0 && !prints.list.includes(print))) return;
    if (world.firmAt?.(print.at[0], print.at[2]) === false) return;
    if (n < 0 && !tiles.length) return;
    const slot = slots.pop();
    if (slot === undefined) return;
    const { normal, up, side } = print;
    const { wide, tall, rise } = TILE;
    // Towards the thumb.
    right.fromArray(normal).cross(nose.fromArray(up)).multiplyScalar(side).normalize();
    const [x, y, z] = spot
      .fromArray(print.at)
      .addScaledVector(right, n < 0 ? -ASIDE : 0)
      .toArray();
    const back: Vec3 = [-normal[0], -normal[1], -normal[2]];
    let touched = 0;
    for (let j = 0; j < UP; j++)
      for (let i = 0; i < ACROSS; i++) {
        const u = (i / (ACROSS - 1) - 0.5) * wide;
        const v = (j / (UP - 1) - 0.5) * tall + rise;
        spot.set(
          x + right.x * u + up[0] * v + normal[0] * 0.1,
          y + right.y * u + up[1] * v + normal[1] * 0.1,
          z + right.z * u + up[2] * v + normal[2] * 0.1,
        );
        const hit = this.ray(spot, back, 0.24);
        // No hand goes down into a hollow, so there is nothing of it in there.
        const deep = (hit?.distance ?? 0.2) - 0.1;
        const touch = hit ? 1 - Math.max(0, min(1, (deep - 0.035) / 0.045)) : 0;
        touched += touch;
        const k = slot * POINTS + j * ACROSS + i;
        spot.addScaledVector(nose.fromArray(back), 0.1 + min(deep, 0.08) - OFF);
        at.setXYZ(k, spot.x, spot.y, spot.z);
        own.setX(k, touch);
      }
    // The rock there is not as it was when that hand lay on it.
    if (touched < POINTS * 0.3) {
      at.array.fill(0, slot * POINTS * 3, (slot + 1) * POINTS * 3);
      slots.push(slot);
      return;
    }
    const mine = n < 0 ? (tiles.pop() ?? null) : null;
    const tile = mine ?? (n < 0 ? 0 : (old[n]?.shape ?? 0) % OLD);
    if (mine !== null) this.draw(mine, ownPads(this.options.digits, print.bends), OWN);
    const [left, low] = [tile % COLUMNS, floor(tile / COLUMNS)];
    for (let j = 0; j < UP; j++)
      for (let i = 0; i < ACROSS; i++)
        picture.setXY(
          slot * POINTS + j * ACROSS + i,
          (left + i / (ACROSS - 1)) / COLUMNS,
          (low + j / (UP - 1)) / ROWS,
        );
    shown.set(key, { slot, tile: mine });
    if (n < 0) this.leave(slot, print);
    else this.leave(slot, print, old[n]?.left, LATE);
    at.needsUpdate = picture.needsUpdate = true;
  }

  /** When it was left there, and how much of it there is. */
  private leave(slot: number, print: Print, left = 0.55 + 0.45 * print.warm, late = 0): void {
    const born = this.born.get(print) ?? -1e4;
    for (let k = slot * POINTS; k < (slot + 1) * POINTS; k++) {
      this.own.setY(k, born);
      this.own.setZ(k, left);
      this.own.setW(k, late);
    }
    this.own.needsUpdate = true;
  }

  private draw(tile: number, pads: Parameters<typeof press>[0], scale: number): void {
    const one = new Uint8Array(TILE.across * TILE.up);
    press(pads, scale, one);
    const [left, low] = [(tile % COLUMNS) * TILE.across, floor(tile / COLUMNS) * TILE.up];
    for (let j = 0; j < TILE.up; j++)
      this.pixels.set(
        one.subarray(j * TILE.across, (j + 1) * TILE.across),
        (low + j) * COLUMNS * TILE.across + left,
      );
    this.map.needsUpdate = true;
  }

  dispose(): void {
    const { mesh, services } = this;
    if (mesh) {
      services?.render.remove(mesh);
      mesh.geometry.dispose();
    }
    this.map.dispose();
  }
}

/** From 0 to 1, by how many seconds it lay there. */
const warmth = (seconds: number) => min(1, Math.max(0, seconds / FULL));

const SHADE = `
  float shape = texture2D(hands, onPicture).r;
  if (shape < 0.004) return vec4(0.0);
  // What grows there is not a coat of paint: it stands in specks, and thins out where less of it lives.
  vec3 cell = at * 210.0;
  vec3 low = floor(cell), part = fract(cell);
  part = part * part * (3.0 - 2.0 * part);
  #define SPECK(o) fract(sin(dot(low + o, vec3(12.9898, 78.233, 37.719))) * 43758.5453)
  float speck = mix(
    mix(mix(SPECK(vec3(0, 0, 0)), SPECK(vec3(1, 0, 0)), part.x),
      mix(SPECK(vec3(0, 1, 0)), SPECK(vec3(1, 1, 0)), part.x), part.y),
    mix(mix(SPECK(vec3(0, 0, 1)), SPECK(vec3(1, 0, 1)), part.x),
      mix(SPECK(vec3(0, 1, 1)), SPECK(vec3(1, 1, 1)), part.x), part.y), part.z);
  float far = distance(at, cameraPosition);
  speck = mix(speck, 0.5, smoothstep(0.8, 3.5, far));
  float patchy = 0.5 + 0.25 * sin(at.x * 31.0 + 4.0 * sin(at.y * 13.0)) + 0.25 * sin(at.z * 27.0 + at.y * 19.0);
  // Of an old one the edges have gone, and holes have come into it.
  float worn = 1.0 - mark.z;
  float lives = shape * mark.x * smoothstep(0.75 * worn, 0.4 + 1.0 * worn, 0.55 * patchy + 0.35 * speck + 0.4 * shape);
  lives *= 0.7 + 0.6 * speck;
  // It comes up slowly under the hand, is brightest when that has just gone, and then stays.
  float since = now - mark.y;
  float comes = smoothstep(0.0, 6.0, since);
  float fresh = exp(-max(0.0, since - 8.0) / 45.0);
  float glow = comes * (0.03 + 0.09 * glowWaved(at, mark.w) + 0.07 * fresh) * glowStrength;
  // Those who went before have been gone for a long time.
  if (mark.w > 0.0) glow *= 0.36;
  glow *= (0.35 + 0.65 * mark.z) * (1.0 - smoothstep(18.0, 26.0, far));
  vec3 tint = mix(vec3(0.05, 0.42, 0.38), vec3(0.3, 1.0, 0.76), lives);
  // It is laid over the picture once that is ready for the screen, where a little light is a lot.
  return vec4(0.3 * tint, min(1.0, pow(glow * lives / 0.3, 0.4545)));`;
