import { Quaternion, Vector3, type Material } from 'three';
import { SHOULDER } from './arm';
import type { Rest } from './feeler';
import { blank, CURL, pose } from './pose';
import { chance, clamp, drift, Glide, mix, ramp, Spring } from './springs';

/** How strong the glare has to be for somebody to mind it, and below which the sun is out of the way. */
const HARSH = 0.55;
const GONE = 0.22;
/** Seconds that they put up with it, the first time and every time after that. */
const FIRST = [4.2, 5.4] as const;
const LATER = [6, 9] as const;
/** Seconds after a hand went down, or after a wince with no hand free, before they mind it again. */
const AGAIN = 14;
const ALONE = 45;
/** Seconds from the wince to the hand, which comes up while the eyes are shut, and there and back. */
const AFTER = 0.14;
const RISES = 0.62;
const SINKS = [0.95, 1.2] as const;
/** Seconds that the sun has to be out of the way before the arm believes it. */
const TRUSTS = 0.55;
/** Metres from the eyes to the hand, and the furthest from the shoulder that is still at ease. */
const HELD = 0.41;
const EASY = 0.6;
/** The part of the hand that is held before the sun, from the middle of the palm: the lower fingers. */
const MIDST = 0.035;
/** Radians that the sun may wander behind a hand before the arm goes after it. */
const SLACK = 0.035;
/** Half of the width of a hand, and its length from the fingers to the heel, in metres. */
const WIDE = 0.043;
const LONG = [-0.125, 0.045] as const;
const SOFT = 0.014;

/** Fingers up and a little inwards, and the palm to the sun. */
const FINGERS = new Vector3(0.42, 0.9, 0.06).normalize();

/** Somebody who may be dazzled. */
export interface Dazzled {
  readonly dt: number;
  readonly now: number;
  /** How much the sun would dazzle them with no hand before it, from 0 to 1. */
  readonly glare: number;
  /** Which way it is, in the space that the hands are drawn in. */
  readonly sun: Vector3;
  /** Whether the left hand could be raised now, and whether one that is raised may stay. */
  readonly free: boolean;
  readonly stays: boolean;
}

/**
 * A hand held up against the sun. Whoever looks into it for long winces and then covers it, and the
 * hand goes down once they look elsewhere. It is seldom, because nobody does this twice in a row.
 */
export class SunShade implements Rest {
  readonly pose = blank();
  private readonly way = new Glide();
  /** Where the hand is held, as two angles from straight ahead. It is always a little late. */
  private readonly side = new Spring();
  private readonly high = new Spring();
  private readonly toward = new Vector3();
  private readonly fingers = new Vector3();
  private readonly palm = new Vector3();
  /** Winces so far. */
  winces = 0;
  held = false;
  /** Seconds of glare that they have put up with, and how many they will. */
  private bore = 0;
  private bears = mix(...FIRST, chance(1, 17));
  private rests = 0;
  private wait = 0;
  private away = 0;
  private time = 0;

  get amount(): number {
    return this.way.value;
  }

  forget(): void {
    this.way.set(0);
    this.held = false;
    this.bore = this.rests = this.wait = this.away = 0;
  }

  /** Returns true in the moment that they wince. */
  update(who: Dazzled): boolean {
    const { dt, glare, sun, free, stays } = who;
    if (dt <= 0) return false;
    this.time += dt;
    this.rests = Math.max(0, this.rests - dt);
    const winced = this.mind(dt, glare, free);
    if (this.held) {
      this.away = glare < GONE ? this.away + dt : 0;
      if (!stays || this.away > TRUSTS) this.lower();
      else if (this.wait > 0) {
        this.wait -= dt;
        if (this.wait <= 0) this.way.to(1, RISES);
      }
    }
    this.way.step(dt);
    if (this.held || this.amount > 0) {
      this.follow(dt, sun);
      this.lay(who.now);
    }
    return winced;
  }

  /** Count what they put up with. It is forgotten sooner than it adds up. */
  private mind(dt: number, glare: number, free: boolean): boolean {
    if (this.held || this.rests > 0) return false;
    this.bore = glare > HARSH ? this.bore + dt : Math.max(0, this.bore - 2 * dt);
    if (this.bore < this.bears) return false;
    this.winces++;
    this.bore = 0;
    this.bears = mix(...LATER, chance(this.winces, 23));
    this.rests = ALONE;
    if (!free) return true;
    this.held = true;
    this.wait = AFTER;
    this.away = 0;
    return true;
  }

  private lower(): void {
    this.held = false;
    this.wait = 0;
    this.rests = AGAIN;
    if (this.amount > 0) this.way.to(0, mix(...SINKS, chance(this.winces, 31)));
  }

  /** The arm goes after the sun, but not for every small turn of the head. */
  private follow(dt: number, sun: Vector3): void {
    // Once it is let go, it sinks from where it was.
    if (!this.held) return;
    const across = Math.atan2(sun.x, Math.max(-sun.z, 0.05));
    const up = Math.atan2(sun.y, Math.hypot(sun.x, sun.z));
    // Until it can be seen it goes straight to the right place.
    const slack = SLACK * this.amount;
    for (const [one, way] of [
      [this.side, across],
      [this.high, up],
    ] as const) {
      const goal = clamp(way, -0.5, 0.5);
      if (this.amount <= 0) one.set(goal);
      const off = goal - one.value;
      one.step(dt, one.value + Math.sign(off) * Math.max(0, Math.abs(off) - slack), 11);
    }
  }

  private lay(now: number): void {
    const { toward, fingers, palm, side, high, amount } = this;
    const down = 1 - amount;
    toward.set(Math.sin(side.value), Math.tan(high.value), -Math.cos(side.value)).normalize();
    // Across the body the arm is shorter, so the hand comes closer.
    let near = HELD;
    while (near > 0.3 && palm.copy(toward).multiplyScalar(near).distanceTo(SHOULDER) > EASY)
      near -= 0.01;
    // Nobody holds an arm up without it swaying a little.
    const slow = 0.7 * now;
    fingers.copy(FINGERS);
    fingers.x += 0.05 * drift(slow, 3) + 0.25 * down;
    fingers.z -= 0.55 * down;
    fingers.addScaledVector(toward, -0.8 * fingers.dot(toward) * amount).normalize();
    palm.copy(toward).multiplyScalar(near).addScaledVector(fingers, -MIDST);
    palm.x += 0.004 * drift(slow, 5);
    // It comes up from below, on a curve that swings out a little.
    palm.y += 0.005 * drift(slow, 7) - 0.05 * down;
    palm.x -= 0.05 * Math.sin(Math.PI * amount);
    const open = ramp(amount, 0.35, 1);
    this.pose.set(
      pose(
        [palm.x, palm.y, palm.z],
        [fingers.x, fingers.y, fingers.z],
        [toward.x + 0.1, toward.y - 0.25 * down, toward.z],
        [0, 0, 0, 0],
        { thumb: mix(0.3, 0.12, open), spread: -0.022, elbow: 0.42 },
      ),
    );
    // Loose on the way, and closed up against the light, but never flat as a board.
    for (let f = 0; f < 4; f++)
      this.pose[CURL + f] =
        mix(0.36 + 0.06 * f, 0.1 + 0.025 * f, open) + 0.02 * drift(slow, 11 + 4 * f);
  }
}

const eye = new Vector3();
const ray = new Vector3();
const back = new Quaternion();
/**
 * How much of the light a hand really keeps from the eyes, from 0 to 1: whether the line from them to
 * the sun goes through it. `at` is the middle of the palm and `turn` how the hand is turned.
 */
export function covers(at: Vector3, turn: Quaternion, sun: Vector3): number {
  back.copy(turn).invert();
  eye.copy(at).negate().applyQuaternion(back);
  ray.copy(sun).applyQuaternion(back);
  // The palm lies across X, with the thumb at +Y and the fingers at -Z.
  if (Math.abs(ray.x) < 0.05 * ray.length()) return 0;
  const far = -eye.x / ray.x;
  if (far <= 0) return 0;
  const [y, z] = [eye.y + ray.y * far, eye.z + ray.z * far];
  const aside = ramp(WIDE - Math.abs(y), -SOFT, SOFT);
  return aside * ramp(Math.min(z - LONG[0], LONG[1] - z), -SOFT, SOFT);
}

/**
 * Light on an arm that is held against the sun: the side that they see lies in its own shadow, and
 * the sun only runs along the edges. `amount` goes from 0 to 1, and `sun` is the way there.
 */
export function backlit(material: Material, amount: { value: number }, sun: Vector3): void {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { backlit: amount, behind: { value: sun } });
    shader.fragmentShader =
      'uniform float backlit;\nuniform vec3 behind;\n' +
      shader.fragmentShader.replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        if (backlit > 0.0) {
          float rim = smoothstep(-0.72, 0.15, dot(normal, behind));
          // Only while the sun is behind the arm, and not beside it.
          rim *= rim * smoothstep(0.8, 0.95, -behind.z);
          reflectedLight.directDiffuse *= 1.0 - 0.86 * backlit;
          reflectedLight.indirectDiffuse *= 1.0 - 0.3 * backlit;
          reflectedLight.directDiffuse +=
            backlit * rim * vec3(3.4, 2.7, 1.8) * (0.1 + diffuseColor.rgb);
        }`,
      );
  };
  material.customProgramCacheKey = () => 'against-the-sun';
}
