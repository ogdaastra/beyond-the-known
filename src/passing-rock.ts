import { Quaternion, Vector3 } from 'three';
import { RockVoice, type Close, type Four, type WebAudio } from './audio';
import {
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type RayGroup,
  type Vec3,
} from './contracts';

/** Rock, whatever was built out of it, and what grows there and is as hard. */
const solid: readonly RayGroup[] = ['terrain', 'static'];

/** Metres from the middle of the hull that rock is still heard from. */
export const REACH = 28;
/** Half of the hull: across, up and along. */
const HULL = [2.4, 0.6, 2.1] as const;

/** To the right, to the left, above and below. For each, the way across it that a look is tilted. */
const sides = [
  { out: new Vector3(1, 0, 0), over: new Vector3(0, 1, 0) },
  { out: new Vector3(-1, 0, 0), over: new Vector3(0, 1, 0) },
  { out: new Vector3(0, 1, 0), over: new Vector3(1, 0, 0) },
  { out: new Vector3(0, -1, 0), over: new Vector3(1, 0, 0) },
] as const;
/** Radians from the nose of the rays in one look. Whatever slips between two of them meets the next. */
const fan = [0.45, 0.8, 1.15, 1.5, 1.95] as const;
/** Each look at a side is tilted another way, so that something short is found as well. */
const tilts = [0, 0.4, 0, -0.4] as const;
/** Metres of flight between two looks, and the most seconds. */
const [STRIDE, SELDOM] = [0.2, 0.1];
/** Metres behind them after which whatever is still to come matters more. */
const PAST = 3;
/** Something this far round towards the tail has gone by. */
const GONE = Math.cos(2.7);
/** Metres a second that nothing swims at. It was put there. */
const PUT = 60;

/** Where the hull is, and which way it lies. */
export interface Hull {
  readonly position: Vector3;
  readonly turn: Quaternion;
}

/**
 * Finds the rock that a hull flies past: the nearest on each of its four sides. What was found keeps
 * its place in the world, so a pillar is ahead first, then beside them, and then behind.
 */
export class PassingRock {
  private readonly found: (Vector3 | null)[] = sides.map(() => null);
  private readonly looks = sides.map(() => 0);
  private next = 0;
  private wait = 0;
  private readonly last = new Vector3();
  private known = false;
  private readonly by = new Vector3();
  private readonly way = new Vector3();
  private readonly off = new Vector3();
  private readonly tail = new Vector3();
  private readonly back = new Quaternion();
  /** Metres a second. */
  speed = 0;

  constructor(
    private readonly ray: (from: Vec3, way: Vec3, most: number) => { readonly point: Vec3 } | null,
  ) {}

  clear(): void {
    this.found.fill(null);
    this.known = false;
    this.speed = 0;
  }

  /** What is close by on each side now, or null where nothing is. */
  update(dt: number, { position, turn }: Hull): Four<Close | null> {
    const { by, last } = this;
    by.subVectors(position, last).divideScalar(dt);
    if (!this.known || by.length() > PUT) {
      this.clear();
      by.set(0, 0, 0);
    }
    this.known = true;
    last.copy(position);
    this.speed = by.length();
    this.back.copy(turn).invert();
    return [
      this.close(0, position),
      this.close(1, position),
      this.close(2, position),
      this.close(3, position),
    ];
  }

  /** Looks for more, on one side at a time. Call it as often as is convenient. */
  look(dt: number, { position, turn }: Hull): void {
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = Math.min(SELDOM, STRIDE / Math.max(0.1, this.speed));
    const i = this.next;
    this.next = (i + 1) % sides.length;
    const side = sides[i];
    if (!side) return;
    const count = this.looks[i] ?? 0;
    this.looks[i] = count + 1;
    const tilt = tilts[count % tilts.length] ?? 0;
    const { way } = this;
    let near = Infinity;
    const meet = () => {
      const hit = this.ray(position.toArray(), way.toArray(), REACH);
      if (!hit) return;
      const at = new Vector3(...hit.point);
      const far = this.matters(at, position, turn);
      if (far >= near) return;
      near = far;
      this.found[i] = at;
    };
    const held = this.found[i];
    if (held) {
      near = this.matters(held, position, turn);
      // The same rock, straight out from the hull: it was met by a ray that went up or down to it.
      const over = this.off.copy(side.over).applyQuaternion(turn);
      way.subVectors(held, position);
      way.addScaledVector(over, -way.dot(over)).normalize();
      meet();
    }
    for (const angle of fan) {
      way
        .set(0, 0, -Math.cos(angle))
        .addScaledVector(side.out, Math.sin(angle) * Math.cos(tilt))
        .addScaledVector(side.over, Math.sin(angle) * Math.sin(tilt))
        .applyQuaternion(turn);
      meet();
    }
  }

  /** Metres to it, and as if it were further off once it is behind them. What is still to come goes first. */
  private matters(at: Vector3, position: Vector3, turn: Quaternion): number {
    const far = at.distanceTo(position);
    const behind = this.off
      .subVectors(at, position)
      .dot(this.tail.set(0, 0, 1).applyQuaternion(turn));
    return far + 1.5 * Math.max(0, behind - PAST);
  }

  private close(i: number, position: Vector3): Close | null {
    const found = this.found[i];
    if (!found) return null;
    const { by, way, back } = this;
    way.subVectors(found, position);
    const far = way.length();
    if (far < 1e-3) return null;
    way.divideScalar(far);
    const closing = way.dot(by);
    way.applyQuaternion(back);
    if (far > REACH || -way.z < GONE) {
      this.found[i] = null;
      return null;
    }
    const [x, y, z] = [way.x / HULL[0], way.y / HULL[1], way.z / HULL[2]];
    return { at: found, clear: Math.max(0, far - 1 / Math.hypot(x, y, z)), closing };
  }
}

export interface Flight {
  /** The hull with somebody at its controls, or null. */
  readonly hull: () => Hull | null;
  /** They asked for softer sounds. */
  readonly gentle: () => boolean;
}

/** Lets the pilot of the Manta hear the rock that they fly past. */
export function passingRock(
  audio: WebAudio,
  { render, clock, world, physics }: GameServices,
  { hull, gentle }: Flight,
): GameSystem {
  const passing = new PassingRock((from, way, most) => physics.raycast(from, way, most, solid));
  const voice = new RockVoice();
  audio.attach(voice);
  /** The hull, for as long as there is water between it and the rock to carry a sound. */
  const flown = () => {
    const now = clock.paused ? null : hull();
    if (!now) return null;
    const water = world.sampleWater(now.position.toArray());
    // The cabin is dry, with the sea all round it. After a leap there is only air out there.
    return water.submerged || water.around !== undefined ? now : null;
  };
  return {
    id: 'passing-rock',
    // Right behind the physics. Later on something solid has moved again, and then the first ray of
    // a frame costs a hundred times as much as any other.
    order: SYSTEM_ORDER.physics + 1,
    fixedUpdate(dt) {
      const now = flown();
      if (now) passing.look(dt, now);
    },
    update(dt) {
      if (dt <= 0 && !clock.paused) return;
      const now = flown();
      if (now)
        voice.hear(dt, passing.update(dt, now), render.camera.position, passing.speed, gentle());
      else {
        passing.clear();
        voice.rest(dt);
      }
    },
  };
}
