import { Matrix4, Quaternion, Vector3 } from 'three';
import { HAND_COMES, type Grasp, type Vec3 } from '../contracts';
import {
  blank,
  CURL,
  curls,
  gripped,
  pose,
  readTrack,
  THUMB,
  type Curl,
  type Key,
  type Pose,
} from './pose';
import { clamp, ramp, smooth } from './springs';

/**
 * A hand that uses something: it goes to the very part that is meant, stays with that for as long as
 * it moves, and lets go. All of it is written for the left hand like every pose, and is fitted anew in
 * every frame to where that part is.
 */

/** From the middle of the palm to the pad of the finger that points, and to what two fingers hold. */
const TIP: Vec3 = [0.008, 0.036, -0.138];
const PINCH: Vec3 = [0.069, 0.028, -0.048];
/** To the skin of an open palm. */
const SKIN = 0.021;
const holding: Curl = [0.64, 0.66, 0.74, 0.82];

/** Seconds that a hand stays on something that does not say, and those of one knock on glass. */
const STAYS = { press: 0.13, pinch: 0.34, grip: 0.36, lay: 0.3, tap: 0.3 } as const;
const KNOCK = 0.15;
/** Seconds until it is out of the way again, and back where it was. */
const LEAVES = 0.15;
const BACK = 0.46;

/** Metres from their eyes to something that they need not lean after, and how far they lean. */
const EASY = 0.68;
const LEANS = 0.42;
/** An arm goes no further than this, and nobody holds a hand right before their eyes. */
const [NEAREST, FURTHEST] = [0.33, 0.9];
/** What is further to the side than this, as a share of how far away it is, is let go of. */
const ASIDE = 1.25;
const ACROSS = 0.6;

const at = new Vector3();
const [n, up, across] = [new Vector3(), new Vector3(), new Vector3()];
const [fingers, palm] = [new Vector3(), new Vector3()];
const turn = new Quaternion();
const basis = new Matrix4();
const AHEAD = new Vector3(0, 0, -1);
/** The way that a thumb likes to be, whatever the hand is round. */
const THUMBS = new Vector3(0.62, 0.78, 0);

/** The hand of which the point `of`, in the space of its palm, is at `there`. */
function placed(there: Vector3, of: Vec3, curl: Curl, thumb: number, elbow: number): Pose {
  const made = pose([0, 0, 0], fingers.toArray(), palm.toArray(), curl, { thumb, elbow });
  across.fromArray(of).applyQuaternion(turn.fromArray(made, 3)).negate().add(there);
  across.toArray(made);
  return made;
}

/** Where an elbow hangs while its hand is out ahead. */
const HANGS = new Vector3(-0.27, -0.44, -0.12);

/** Each of them with its hand `off` metres short of it, and `open` from 0 to 1. */
const shapes = {
  press(off: number): Pose {
    // The way that the forearm comes, and never flat along what the button is on.
    fingers.copy(at).sub(HANGS).normalize().addScaledVector(n, -0.5).normalize();
    const into = -fingers.dot(n);
    if (into < 0.3) fingers.addScaledVector(n, into - 0.3);
    palm.set(0.3, -0.95, 0);
    across.copy(at).addScaledVector(n, off);
    return placed(across.clone(), TIP, curls.point, 0.95, 0.34);
  },
  pinch(off: number, open: number, round: number): Pose {
    palm.copy(n).negate();
    fingers.set(0.28, 0.9, 0).addScaledVector(AHEAD, 0.45 + 0.6 * Math.abs(n.y));
    fingers.addScaledVector(n, -fingers.dot(n)).normalize();
    fingers.applyAxisAngle(n, -round);
    // The wrist hangs a little lower than flat against it.
    palm.addScaledVector(fingers, 0.3);
    across.copy(at).addScaledVector(n, off);
    const curl = holding.map((c) => c * (1 - 0.4 * open)) as unknown as Curl;
    return placed(across.clone(), PINCH, curl, 0.5 - 0.35 * open, 0.42);
  },
  lay(off: number, open: number): Pose {
    palm.copy(n).negate();
    const level = Math.abs(n.y);
    fingers.set(0.14 + 0.1 * level, 1 - level, 0).addScaledVector(AHEAD, level);
    fingers.addScaledVector(n, -fingers.dot(n)).normalize();
    // It comes down heel last, and the fingers give.
    fingers.addScaledVector(n, 0.5 * open);
    across.copy(at).addScaledVector(n, SKIN + off);
    return placed(across.clone(), [0, 0, -0.03], open > 0.5 ? curls.rest : curls.flat, 0.1, 0.42);
  },
} as const;

/** How far a fist goes round a bar to where its arm comes from, and how far it leans along that. */
const [ROUND, ALONG] = [1.05, 0.5];
/** A fist round the bar, from the side that suits a left hand. */
function grip(off: number, open: number, thick: number, hooks: number, down: boolean): Pose {
  bar.copy(up).multiplyScalar(down ? -1 : 1);
  across.crossVectors(bar, n);
  // The forearm that it belongs to comes from about here.
  arm.copy(HANGS).sub(at).normalize();
  const round = Math.atan2(arm.dot(across), arm.dot(n));
  const along = clamp(Math.asin(clamp(arm.dot(bar), -1, 1)), -ALONG, ALONG);
  basis.makeBasis(across, bar, n);
  basis.multiply(tip.makeRotationY(clamp(round, -ROUND, ROUND) - hooks * 0.4));
  basis.multiply(tip.makeRotationX(-along));
  basis.setPosition(across.copy(at).addScaledVector(n, off));
  const made = blank();
  gripped(basis, -1, made, thick);
  for (let f = CURL; f <= THUMB; f++) made[f] = (made[f] ?? 0) * (1 - 0.72 * open);
  return made;
}
const tip = new Matrix4();
const [bar, arm] = [new Vector3(), new Vector3()];

export class Using {
  private time = 0;
  /** When the hand lets go of it. */
  private off: number;
  private lost = false;
  private readonly keys: Key[] = [];
  private readonly frame = new Matrix4();
  private leans = 0;
  /** Their thumb is at the lower end of a bar. */
  private down: boolean | null = null;

  constructor(
    readonly grasp: Grasp,
    /** 0 is the left hand and 1 the right one. */
    readonly side: 0 | 1,
    /** Metres from their eyes to it, for somebody on their feet. In a seat nobody leans after it. */
    far: number | null,
    /** The hand is close by, from the last time. */
    near = false,
  ) {
    if (near) this.time = HAND_COMES / 2;
    this.off = HAND_COMES + (grasp.holds ?? STAYS[grasp.way]);
    if (far !== null) this.leans = clamp(far - EASY, 0, LEANS);
  }

  /** The hand is on it, or on its way there. */
  get busy(): boolean {
    return this.time < this.off;
  }
  get over(): boolean {
    return this.time >= this.off + BACK;
  }
  /** Seconds until the hand is on it. */
  get wait(): number {
    return Math.max(0, HAND_COMES - this.time);
  }
  /** Metres that they lean ahead to get at it. */
  get lean(): number {
    const { time, off } = this;
    return (
      this.leans * smooth(ramp(time, 0, HAND_COMES)) * (1 - smooth(ramp(time, off, off + 0.5)))
    );
  }
  /** Leave it, as soon as the hand has been there. */
  let(): void {
    this.off = Math.min(this.off, Math.max(this.time, HAND_COMES));
  }

  /**
   * `fit` says where that part is now, in the space of the hands, or null once it is gone. `free` is
   * for somebody on their feet, who can walk away from it.
   */
  update(dt: number, fit: (grasp: Grasp) => Matrix4 | null, free: boolean): void {
    this.time += dt;
    if (this.lost) return;
    const there = fit(this.grasp);
    const { frame } = this;
    if (there) frame.copy(there);
    at.setFromMatrixPosition(frame);
    if (!there || (free && !this.within())) {
      // What is written stays as it was, and the hand comes back from there.
      this.lost = true;
      this.off = Math.min(this.off, this.time);
      this.write();
      return;
    }
    if (free) {
      const far = -at.z;
      const near = clamp(far, NEAREST, FURTHEST) / far;
      frame.setPosition(at.multiplyScalar(near));
    }
    this.write();
  }
  private within(): boolean {
    const { x, y, z } = at;
    // As far across as the arm on this side goes without its shoulder.
    if (Math.hypot((this.side ? -x : x) + 0.19, y + 0.27) > ACROSS) return false;
    return z < -0.12 && Math.abs(x) < -z * ASIDE + 0.1 && Math.abs(y) < -z * 1.6 + 0.1;
  }

  /** Everything that the hand does, from where that part is now. */
  private write(): void {
    const { grasp, keys, off, side } = this;
    const { way, pulls = 0, strokes = 0 } = grasp;
    const turns = (grasp.turns ?? 0) * (side ? -1 : 1);
    this.frame.extractBasis(across, up, n);
    at.setFromMatrixPosition(this.frame);
    if (side) for (const one of [at, up, n]) one.x *= -1;
    n.normalize();
    up.normalize();
    // Low down on something upright, a wrist only bends so far.
    if (way === 'lay' && n.y < 0) n.setY(n.y * 0.3).normalize();
    // They keep hold of a bar that is turned.
    this.down ??= up.dot(THUMBS) < 0;
    const { down } = this;
    const place = at.clone();
    const shape = (gap: number, open = 0, much = 0): Pose => {
      at.copy(place).addScaledVector(up, strokes * much);
      const out = gap + pulls * much;
      if (way === 'pinch') return shapes.pinch(out, open, turns * (much - 0.5));
      if (way === 'grip') return grip(out, open, grasp.thick ?? 0.017, grasp.hooks ?? 0.35, down);
      if (way === 'lay') return shapes.lay(out, open);
      return shapes.press(out);
    };
    keys.length = 0;
    const comes = HAND_COMES;
    const gap = way === 'press' || way === 'tap' ? 0.05 : 0.07;
    keys.push(
      { time: 0, pose: null },
      { time: comes * 0.62, pose: shape(gap, 1) },
      { time: comes, pose: shape(0), hit: true },
    );
    if (way === 'tap') {
      const many = Math.max(1, Math.round((off - comes) / KNOCK));
      for (let i = 1; i <= many; i++) {
        const next = comes + ((off - comes) * i) / many;
        keys.push(
          { time: next - 0.55 * KNOCK, pose: shape(0.026) },
          { time: next, pose: shape(0), hit: true },
        );
      }
    } else if (off - comes > 0.02) {
      const steps = turns || strokes || pulls ? 4 : 1;
      for (let i = 1; i <= steps; i++)
        keys.push({
          time: comes + ((off - comes) * i) / steps,
          pose: shape(way === 'press' ? -0.002 : 0, 0, smooth(i / steps)),
          ...(i === steps && { rest: true }),
        });
    }
    const last = keys.at(-1)?.time ?? comes;
    const away = shape(gap * 1.15, 0.85, 1);
    away[1] = (away[1] ?? 0) - 0.02;
    keys.push({ time: last + LEAVES, pose: away }, { time: last + BACK, pose: null });
  }

  /** Where the hand is now, if it would be at `base` without this. Returns how much it is about it. */
  read(base: Pose, out: Pose): number {
    const { time, off, keys } = this;
    if (time <= 0 || keys.length < 2 || this.over) {
      out.set(base);
      return 0;
    }
    readTrack({ keys }, time, base, out);
    return ramp(time, 0.3 * HAND_COMES, HAND_COMES) * (1 - ramp(time, off + 0.04, off + BACK));
  }
}
