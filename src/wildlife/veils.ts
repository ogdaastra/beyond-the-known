import { Vector3, type BufferGeometry } from 'three';
import {
  SYSTEM_ORDER,
  discoveryId,
  entityId,
  type DiscoveryId,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { SCAN_REACH } from '../core/scan-reach';
import { Flesh } from './flesh';
import { Herd, type Look } from './herd';
import { chance, type Ground } from './land';
import type { Senses } from './living-sea';
import type { Point } from './round';
import { clamp, ease, pose } from './sea';
import { Sighting } from '../core/sighting';
import { hide, type Frame } from './skin';

/** Metres to the tips of the tallest blades. */
const TALL = 2.7;
/** Further off than this it is not drawn. */
const FAR = 120;

/** Rooted, and bends in one long wave after another. `live` is its turn, its light, and its give. */
const bend: Frame = {
  head: 'attribute vec3 live;',
  // Light comes through the blades, so they are never lit as walls.
  normal: /* glsl */ `
    skinLight = live.y;
    objectNormal = normalize(objectNormal * 0.45 + vec3(0.0, 1.0, 0.0));
  `,
  position: /* glsl */ `
    float skinGive = transformed.y * transformed.y * 0.05 * live.z;
    transformed.x += skinGive * (sin(skinTime * 0.75 + live.x) + 0.35 * sin(skinTime * 1.9 + live.x * 2.3 + limb.y));
    transformed.z += skinGive * 0.7 * cos(skinTime * 0.6 + live.x * 1.4 + limb.y * 0.5);
  `,
};

/** One clump: seven broad blades from one foot, each with a seam that glows a little at night. */
function clump(): BufferGeometry {
  const flesh = new Flesh();
  for (let i = 0; i < 7; i++) {
    const turn = i * 2.39996;
    const lean = 0.12 + 0.36 * chance(i + 0.7);
    const tall = TALL * (0.72 + 0.28 * chance(i * 3.1));
    const wide = 0.085 + 0.04 * chance(i * 1.9);
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
    const at = (out: number, y: number, side: number) =>
      [sin * out + cos * side, y, cos * out - sin * side] as const;
    flesh.fin({
      root: [at(0.05, -0.15, wide), at(0.05, -0.15, -wide)],
      tip: [at(lean, tall, wide * 0.3), at(lean, tall, -wide * 0.3)],
      ...{ thick: 0.035, steps: 6, tint: 0x3f6b4c, edge: 0x9fb866, glow: 0.7, beat: i },
    });
  }
  return flesh.knob([0, 0.02, 0], [0.16, 0.09, 0.16], 0x2f3f33, 0x55664a, 0, 8).build();
}

export const veilLook: Look = {
  name: 'veil-weed',
  body: clump,
  hide: { name: 'veil', frame: bend, marks: 9, depth: 0.35, glow: 0xbfe07a },
  material: () => hide(0.7),
};

interface Stand {
  readonly ground: Ground;
  /** Height of the bed under the middle of it, once that has loaded. */
  bed: number | null;
  slots: readonly number[];
  /** Where each of them stands. */
  seats: readonly Vec3[];
}

/**
 * Tall weed in close stands, on land and on the sea bed. Whoever is in the middle of one is very
 * hard to see. The edge of it hides half of them, and crashing about in it gives them away.
 */
export class Veils implements GameSystem {
  readonly id = 'veils';
  readonly order = SYSTEM_ORDER.gameplay - 5;
  readonly stands: Stand[] = [];
  private services: GameServices | null = null;
  private herd: Herd | null = null;
  private sighting: Sighting | null = null;
  private discovery: DiscoveryId | null = null;
  private readonly off: Unsubscribe[] = [];
  private readonly time = { value: 0 };
  private readonly eye: Point = [0, 0, 0];
  private readonly gaze: Point = [0, 0, 1];
  private readonly facing = new Vector3();
  private count = 0;
  private light = -1;
  private give = -1;

  constructor(private readonly senses: Pick<Senses, 'still' | 'watch'>) {}

  /** How well somebody with their eyes here is hidden, from 0 to 1. */
  cover([x, y, z]: Vec3): number {
    let most = 0;
    for (const { ground, bed } of this.stands) {
      if (bed === null) continue;
      const { at, radius } = ground;
      const out = Math.hypot(x - at[0], z - at[2]);
      if (out > radius || y > bed + TALL + 0.6 || y < bed - 1.5) continue;
      // Low down is better, and nobody is hidden with their head out of the top.
      const deep = 1 - ease(y - bed, TALL * 0.62, TALL + 0.3);
      most = Math.max(
        most,
        clamp((radius - out) / Math.min(2, radius * 0.5)) * (0.25 + 0.75 * deep),
      );
    }
    return most;
  }

  init(services: GameServices): void {
    if (this.services) throw new Error('The weed is already up');
    this.services = services;
    const { render, content } = services;
    for (const one of content.bundle.creatures) {
      if (one.habit !== 'veils' || one.deprecated) continue;
      for (const ground of one.grounds ?? [])
        this.stands.push({ ground, bed: null, slots: [], seats: [] });
      if (!one.scanDiscovery || this.sighting) continue;
      this.sighting = new Sighting({ eye: this.eye, gaze: this.gaze });
      this.discovery = discoveryId(one.scanDiscovery);
      this.off.push(
        this.senses.watch(entityId(one.id), this.discovery, {
          position: this.sighting.position,
          body: this.sighting.body,
          radius: SCAN_REACH,
          aim: 0,
          yields: true,
        }),
      );
    }
    const total = this.stands.reduce((sum, { ground }) => sum + ground.count, 0);
    if (total) this.herd = new Herd(render, veilLook, total, this.time);
  }

  /** It takes root when the ground under all of it is there, and stays. */
  private root(stand: Stand, { world }: GameServices): boolean {
    const { herd } = this;
    const { at, radius, count } = stand.ground;
    const middle = world.heightAt(at[0], at[2]);
    if (!herd || middle === null) return false;
    for (const by of [-radius, radius])
      if (world.heightAt(at[0] + by, at[2]) === null || world.heightAt(at[0], at[2] + by) === null)
        return false;
    const wet = middle < 0;
    const slots: number[] = [];
    const seats: Vec3[] = [];
    const seat: Point = [0, 0, 0];
    for (let i = 0; i < count; i++) {
      const turn = i * 2.39996 + at[0];
      const far = radius * Math.sqrt((i + 0.5) / count);
      seat[0] = at[0] + Math.sin(turn) * far;
      seat[2] = at[2] + Math.cos(turn) * far;
      const y = world.heightAt(seat[0], seat[2]);
      // None on a cliff, and none across the tide line.
      if (y === null || Math.abs(y - middle) > radius * 0.6 || (wet ? y > -TALL - 0.5 : y < 0.4))
        continue;
      seat[1] = y;
      const spin = chance(i * 5.3) * Math.PI * 2;
      const size = 0.78 + 0.32 * chance(i * 2.7 + at[2]);
      pose(herd.matrices, this.count, seat, 0, Math.sin(spin), 0, Math.cos(spin), size);
      herd.live.setXYZ(this.count, seat[0] * 0.35 + seat[2] * 0.22, 0, 1);
      slots.push(this.count++);
      seats.push([...seat]);
    }
    stand.bed = middle;
    stand.slots = slots;
    stand.seats = seats;
    return true;
  }

  update(dt: number): void {
    const { services, herd, sighting } = this;
    if (!services || !herd || services.clock.paused) return;
    this.time.value = (this.time.value + dt) % 7200;
    const { camera } = services.render;
    camera.position.toArray(this.eye);
    camera.getWorldDirection(this.facing).toArray(this.gaze);
    sighting?.reset();
    let grown = false;
    let near = false;
    for (const stand of this.stands) {
      const { at, radius } = stand.ground;
      const off = Math.hypot(at[0] - this.eye[0], at[2] - this.eye[2]);
      if (off > FAR) continue;
      if (stand.bed === null) grown = this.root(stand, services) || grown;
      if (stand.bed === null) continue;
      near = true;
      if (off > radius + SCAN_REACH) continue;
      for (const seat of stand.seats)
        for (const up of [0.2, 0.5, 0.8]) sighting?.consider(seat, 0.45, TALL * up);
    }
    if (this.discovery && services.discovery.isRecorded(this.discovery)) sighting?.reset();
    const light = 0.05 + 0.4 * ease(1 - (services.sky?.daylight ?? 1), 0.4, 0.9);
    const give = this.senses.still() ? 0.25 : 1;
    // Written again only when there is something to say.
    if (grown || Math.abs(light - this.light) > 0.02 || give !== this.give) {
      this.light = light;
      this.give = give;
      for (let i = 0; i < this.count; i++) {
        herd.live.setY(i, light);
        herd.live.setZ(i, give);
      }
      herd.show(this.count);
    }
    herd.mesh.visible = near && this.count > 0;
  }

  dispose(): void {
    const { services } = this;
    if (!services) return;
    for (const off of this.off.splice(0).reverse()) off();
    this.herd?.dispose(services.render);
    this.herd = null;
    this.sighting = null;
    this.discovery = null;
    this.stands.length = this.count = 0;
    this.light = this.give = -1;
    this.services = null;
  }
}
