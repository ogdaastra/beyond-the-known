import { Euler, Matrix4, Object3D, Quaternion, Vector3, type Material } from 'three';
import type { MovementMode, Sight, SuitLook, Vec3 } from '../contracts';
import { Arm, SHOULDER } from './arm';
import type { HandAt } from './figure/joints';
import type { BodyMotion } from './body';
import type { Rest } from './feeler';
import { Limber } from './limber';
import type { MaskHandling } from './mask';
import { LAP } from './momentum';
import {
  armed,
  beside,
  flying,
  gestures,
  idle,
  projecting,
  pulling,
  reading,
  running,
  seated,
  spanOf,
  support,
  swinging,
  tucked,
  walking,
  type Gesture,
  type GestureName,
} from './moves';
import {
  AHEAD,
  blank,
  carry,
  CURL,
  curls,
  FIST,
  gripped,
  lay,
  lengthOf,
  nudge,
  POSE,
  pose,
  reachTo,
  REACH,
  readCycle,
  readTrack,
  roll,
  shift,
  THUMB,
  TURN,
  unpack,
  type Curl,
  type Pose,
  type Track,
} from './pose';
import type { Snared } from './snared';
import type { Toil } from './toil';
import type { Using } from './using';
import { clamp, drift, ease, mix, ramp, smooth, Spring, SpringTurn } from './springs';
import { arrow, brake, readCrawl, readStroke, readTread } from './strokes';
import { uneven } from '../core/uneven';

/** How a tool is worked: swung, held steady against the work, or pulled at with a bare hand. */
export type WorkStyle = 'swing' | 'steady' | 'pull';

/** Two grips that stay where they are while whoever holds them looks about. */
export interface Controls {
  /** Where each hand is while it has hold of its own, seen from the bench. */
  readonly grips: readonly [Pose, Pose];
  /** How hard each of them pulls at a trigger, where there is one for the first finger. */
  readonly triggers: readonly [number | null, number | null];
  /** From what the eyes see to the bench that the arms are fixed to there, and the turn in that. */
  readonly there: Matrix4;
  readonly turn: Quaternion;
}

/** What the hands have to know each frame. */
export interface Scene {
  readonly dt: number;
  /** The same, but it does not stop with the clock. */
  readonly real: number;
  readonly now: number;
  readonly still: boolean;
  readonly mode: MovementMode;
  /** Less than 1 in a window that is narrower than most. */
  readonly spread: number;
  readonly pitch: number;
  readonly body: BodyMotion;
  /** The tool in the right hand is up to be used, or tipped up at something. */
  readonly using: boolean;
  readonly ready: boolean;
  /** One of the tools of the kit, or one that came from somewhere else. */
  readonly tool: Object3D | null;
  /** They want nothing in their hands, and the tool only comes out to be used. */
  readonly bare?: boolean;
  /** Held up although nothing is done with it. */
  readonly kept: boolean;
  /** How far through a movement of the work, from 0 to 1, or null. */
  readonly work: number | null;
  readonly style: WorkStyle;
  /** Hands on a drive that pulls them along: where its grips are, and how much it pulls. */
  readonly drive: {
    readonly model: Object3D;
    readonly load: number;
    /** Its battery is being changed. They hold it closer, on dry land as well. */
    readonly swapping?: boolean;
    /** It does not pull at all: they look through it, on dry land as well. */
    readonly sight?: Sight;
  } | null;
  /** The battery of the tool in the right hand is being changed. */
  readonly reloading?: boolean;
  /** Straight down a shaft, and palms up under a roof. */
  readonly gliding: boolean;
  readonly bracing: boolean;
  /** Metres to the wall in front of them. */
  readonly wall: number;
  /** A ledge that they pull themselves over, as they see it, left hand and right hand. */
  readonly ledge: readonly [Vector3, Vector3] | null;
  /** The thing that they are reaching for, as they see it. */
  readonly thing: Vector3 | null;
  /** They sit at something that they steer with both hands. */
  readonly controls: Controls | null;
  /** The bracelet is up, and how flat the arm lies there. */
  readonly look: number;
  readonly level: number;
  /** How much of an arm's sway under a picture they want, from 0 to 1. */
  readonly share?: number;
  /** Their mask, while they put it on or take it off. */
  readonly mask?: MaskHandling | null;
  /** Something has shut on their left hand, and they are getting it out. */
  readonly snare?: Snared | null;
  /** Work that is done with bare hands or boots, right down on the ground. */
  readonly toil?: Toil | null;
  /** Something that one of them uses, right where that is. */
  readonly uses?: Using | null;
  /** What each hand lies on, the left one first. */
  readonly rests?: readonly [Rest, Rest];
  /** The left hand, held up against the sun. */
  readonly shade?: Rest;
  /** How much their hands shake, and how hard they hold on, from 0 to 1. */
  readonly tremble?: number;
  readonly clench?: number;
}

/** Where a tool sits in the palm of the right hand, and how it is turned there. */
interface Mount {
  readonly at: Vec3;
  readonly turn?: readonly [x: number, y: number, z: number];
  /** How the hand closes on it, with a finger on its key, if not as on a plain round grip. */
  readonly hold?: { readonly curl: Curl; readonly thumb: number };
  /** The palm of the other hand while both hold it to the work, in the space of the tool. */
  readonly under?: Vec3;
}
/** The point of each tool that sits in the middle of the fist, in its own space. */
const upright = (y: number, z: number): Mount => ({
  at: [-FIST[0], FIST[1] - y, FIST[2] - z],
});
const UNDER: Vec3 = [0, 0.02, -0.12];
const mounts: Readonly<Record<string, Mount>> = {
  // Its handle is a thick one.
  'held-scanner': {
    at: [-0.038, FIST[1], FIST[2] + 0.062],
    hold: { curl: [0.42, 0.6, 0.6, 0.57], thumb: 0.35 },
  },
  'survey-pick': upright(0, -0.02),
  'arc-cutter': { ...upright(-0.02, -0.012), under: UNDER },
  'habitat-builder': upright(-0.02, 0.02),
  // These two lie along the hand, across the palm.
  'sample-kit': {
    at: [-0.032, -0.012, -0.05],
    turn: [0.42, 0, 0],
    under: [0, -0.024, -0.075],
  },
  'long-tongs': {
    at: [-0.032, -0.002, -0.05],
    turn: [0.36, 0, 0],
    under: [0, -0.05, -0.045],
  },
};
const other = upright(0, -0.03);

/** Follows where a hand should be with the weight of an arm. */
class Follower {
  readonly now = blank();
  private readonly at = [new Spring(), new Spring(), new Spring()] as const;
  private readonly turn = new SpringTurn();
  private readonly rest = Array.from({ length: POSE - CURL }, () => new Spring());
  private readonly goal = new Quaternion();
  private fresh = true;

  /** Start from wherever it is asked to be next. */
  forget(): void {
    this.fresh = true;
  }
  /** It stays where it is, and is seen from somewhere else from now on. */
  move(way: Matrix4, turn: Quaternion, side: -1 | 1): void {
    const { now, at, turn: turned } = this;
    if (this.fresh) return;
    for (const [i, axis] of at.entries()) now[i] = axis.value;
    turned.value.toArray(now, TURN);
    shift(now, way, turn, side);
    for (const [i, axis] of at.entries()) axis.set(now[i] ?? 0);
    turned.set(this.goal.fromArray(now, TURN));
  }
  step(dt: number, goal: Pose, rate: number, wrist: number, fingers: number): void {
    const { now, at, turn, rest } = this;
    this.goal.fromArray(goal, TURN);
    if (this.fresh) {
      this.fresh = false;
      for (const [i, axis] of at.entries()) axis.set(goal[i] ?? 0);
      turn.set(this.goal);
      for (const [i, one] of rest.entries()) one.set(goal[CURL + i] ?? 0);
    }
    for (const [i, axis] of at.entries()) now[i] = axis.step(dt, goal[i] ?? 0, rate);
    turn.step(dt, this.goal, wrist).toArray(now, TURN);
    for (const [i, one] of rest.entries()) {
      // Fingers close one after the other, the first one first.
      const late = i < 4 ? fingers * (1.12 - 0.09 * i) : rate;
      now[CURL + i] = one.step(dt, goal[CURL + i] ?? 0, late);
    }
  }
}

const SIDES = [-1, 1] as const;
/** Where the fists go round the two upright grips of a drive, under their coloured rings. */
const gripOf = (side: -1 | 1) =>
  new Matrix4().makeRotationY(0.2 * side).setPosition(0.15 * side, -0.017, 0.1);
const GRIPS = [gripOf(-1), gripOf(1)] as const;
const ONE = new Vector3(1, 1, 1);
/** Seconds from reaching for a handle until the hand starts to close round it, and until it has. */
const CLASPS = [0.16, 0.5] as const;
/** How far the hands have to be on their way to the drive for it to be in them. */
const IN_HAND = 0.4;
/** Metres below its place at which the drive is out of view. */
const SUNK = 0.5;
/** Where something to look through hangs until it is wanted: under the view, tipped up at them. */
const HANGS = [0.03, -0.262, -0.4] as const;
const TIPPED = 0.5;
/** Seconds to put a tool away or to get it out, and to change one for another. */
const STOW = 0.42;
const SWAP = 0.17;
/** How long somebody has to be out of the water's work before they get their tool out again. */
const SETTLED = 0.8;
/** Seconds for which a hand is limp that had to let go of something. */
const SINKS = 0.9;
/** Seconds in which hands go back that did something for no reason. */
const EASES = 0.55;
/** Seconds from one finger to the next while they drum, and from one roll of all four to the next. */
const DRUM = [0.075, 0.46] as const;
const ROLLS = 3;
/** How far an arm goes out to keep somebody up for whom land sways. */
const BALANCE = 0.3;
/** How far somebody reaches from the shoulder without leaning after it, and with their whole back. */
const EASY = 0.53;
const FURTHEST = 0.9;
/** An arm that is pulled at is nearly straight before the shoulder gives. */
const STRETCHED = 0.565;
/** The shoulders of a swimmer, whose head is up while the body lies flat. */
const SWIMMING = new Vector3(0, -0.05, -0.06);
/** What the arms turn about, as they see it. */
const CHEST = new Vector3(0, -0.24, 0.05);
const X = new Vector3(1, 0, 0);
/** How much of the way to their work both arms turn with the tool. The wrists do the rest. */
const AIM = 0.85;

/** Both arms, and everything that they do. */
export class Hands {
  readonly arms: readonly [Arm, Arm];
  /** Where a tool hangs in the right hand. */
  private readonly socket = new Object3D();
  private readonly followers = [new Follower(), new Follower()] as const;
  private readonly goals = [blank(), blank()] as const;
  private readonly stances = SIDES.map(() => ({
    at: new Vector3(),
    turn: new Quaternion(),
    curl: new Float64Array(4),
    thumb: 0,
    spread: 0,
    elbow: 0,
    straight: 0,
  }));
  private readonly step = blank();
  private readonly limbers = [new Limber(3, false), new Limber(8, true)] as const;
  private readonly free = blank();
  private readonly held = blank();
  private readonly draw: Track = {
    keys: [
      { time: 0, pose: this.held },
      { time: 0.5, pose: armed.hip },
      { time: 1, pose: this.free },
    ],
  };
  private readonly tilt = new Quaternion();
  private readonly palm = new Quaternion();
  private readonly wrist = new Quaternion();
  private readonly angles = new Euler(0, 0, 0, 'YXZ');
  private readonly lean = new Vector3();
  private readonly arm = new Vector3();
  private readonly spot = new Vector3().copy(AHEAD);

  private playing: {
    readonly gesture: Gesture;
    readonly name: GestureName | 'deed' | 'habit';
    readonly pace: number;
    time: number;
  } | null = null;
  /** The tool in the hand, which is not yet the one that is asked for. */
  private tool: Object3D | null = null;
  private changing = 0;
  /** How far the right hand is empty, from 0 to 1. */
  private stowed = 0;
  private busy = 0;
  private raised = new Spring();
  private ready = 0;
  private labour = 0;
  /** The left hand is under the tool, which it gets to a little later. */
  private propped = 0;
  private work = 0;
  private towed = 0;
  /** How close they hold it, to get at its battery. */
  private closer = 0;
  /** The tool is turned over for its battery. */
  private opened = 0;
  /** The last drive that they had hold of, which goes down with their hands. */
  private led: Object3D | null = null;
  /** The same, if it is something to look through. */
  private sight: Sight | null = null;
  private pulled = new Spring();
  private glide = 0;
  private brace = 0;
  private tuck = 0;
  private air = 0;
  private ledge = 0;
  private slowing = 0;
  private readonly edges = [blank(), blank()] as const;
  private readonly reaching = blank();
  private tight = 0;
  /** The left hand is on its way down from something that it had to let go of. */
  private limp = 0;
  /** Both hands leave what they did for no reason, and nothing hurries them. */
  private eased = 0;
  /** Seconds since the fingers of the left hand began to drum on what they hold. */
  private drums = Infinity;
  /** How firmly each hand has hold of the mask, from 0 to 1. */
  readonly grips: [number, number] = [0, 0];
  /**
   * For how long each hand has had hold of something that moves by itself: a grip, a lever, a wheel.
   * Once it has closed round that, the two are one thing, and only the arm follows.
   */
  private readonly clasps: [number, number] = [0, 0];
  /** Which arms are fixed to the bench, and no longer to the eyes. */
  readonly seated: [boolean, boolean] = [false, false];
  private steering = false;
  /** How much each arm is taken up with what has the left one. */
  private readonly caught: [number, number] = [0, 0];
  /** How much each hand is at something, and does not only hang there or swing along. */
  private readonly about: [number, number] = [0, 0];
  private readonly back = new Matrix4();
  private readonly home = new Quaternion();
  /** Where the drive is, and one of its grips. */
  private readonly berth = new Matrix4();
  private readonly rail = new Matrix4();

  constructor(material: Material, sleeve: Material) {
    this.arms = [new Arm(-1, sleeve), new Arm(1, material)];
    this.arms[0].model.palm.name = 'left-hand';
    this.arms[1].model.palm.name = 'right-hand';
    this.arms[1].model.palm.add(this.socket);
  }

  /** Put on another suit, without letting go of anything. */
  dress(look: SuitLook): void {
    for (const arm of this.arms) arm.dress(look);
  }

  /** Start a small job. One that is `urgent` cuts short whatever the hands were doing. */
  play(name: GestureName, urgent = false): boolean {
    if (this.playing && this.playing.name !== 'habit' && !urgent) return false;
    this.begin({ name, gesture: gestures[name], pace: 1, time: 0 });
    return true;
  }
  /** Something that nobody asked for. Whatever else there is to be done takes its place. */
  indulge(gesture: Gesture): boolean {
    if (this.playing) return false;
    this.begin({ name: 'habit', gesture, pace: 1, time: 0 });
    return true;
  }
  /** Leave that, if that is what they are at. The hands go back by themselves. */
  unwind(): void {
    this.drums = Infinity;
    if (this.playing?.name !== 'habit') return;
    this.playing = null;
    this.tight = 0;
    this.eased = 1;
  }
  /** The fingers of the left hand on whatever they steer with, one after the other. */
  drum(): void {
    this.drums = 0;
  }
  private begin(playing: NonNullable<Hands['playing']>): void {
    this.playing = playing;
    this.limp = this.eased = 0;
  }
  /** Use something by hand, in the place of whatever they did, and so many times as fast. */
  perform(gesture: Gesture, pace: number): void {
    this.begin({ name: 'deed', gesture, pace, time: 0 });
  }
  /** Whether they are at that very job. */
  does(gesture: Gesture): boolean {
    return this.playing?.gesture === gesture;
  }
  /** What they are doing now, and for how many seconds. */
  get job(): { readonly name: GestureName | 'deed' | 'habit'; readonly time: number } | null {
    return this.playing;
  }
  /** Something small in the left hand for a while, and from when to when. */
  get holds(): Gesture['holds'] {
    return this.playing?.gesture.holds;
  }
  drop(): void {
    this.playing = null;
  }
  /** What the hand was on is gone. It stops there, and sinks back by its own weight. */
  release(): void {
    if (!this.playing) return;
    this.playing = null;
    this.tight = 0;
    this.limp = 1;
  }
  /** What a hand holds on to is another thing from now on. It goes over there before it closes. */
  regrip(i: 0 | 1): void {
    this.clasps[i] = 0;
  }
  /** Start from wherever the hands should be next. */
  forget(): void {
    for (const one of this.followers) one.forget();
    this.playing = null;
    this.changing = this.labour = this.propped = this.towed = this.ledge = this.limp = 0;
    this.eased = 0;
    this.drums = Infinity;
  }

  /** Whether that hand has nothing in it, and is not at something. */
  vacant(i: 0 | 1): boolean {
    return !this.playing && this.towed < 0.05 && (i ? this.stowed >= 1 : this.labour < 0.02);
  }
  /** The tool that can be seen in the right hand. */
  get inHand(): Object3D | null {
    return this.stowed < 0.5 ? this.tool : null;
  }
  /** Both hands on the drive, or on whatever else takes both, from 0 to 1. */
  get full(): number {
    return this.towed;
  }
  /** The same, for a drive that pulls. */
  get towing(): number {
    return this.sight ? 0 : this.towed;
  }
  /** How far something is up at their eyes, in both hands, from 0 to 1. */
  get sighted(): number {
    return this.sight ? this.sight.lift * ramp(this.towed, 0.8, 0.98) : 0;
  }
  /** There are controls in front of them. */
  get controlled(): boolean {
    return this.steering;
  }
  /** A swing or a pull is under way, from 0 to 1. */
  get working(): number {
    return this.labour;
  }

  /** A point of the tool in the right hand, in the space that the hands are drawn in. */
  toolPoint(point: Vector3): Vector3 {
    const { socket } = this;
    const right = this.stances[1];
    point.applyQuaternion(socket.quaternion).add(socket.position);
    return right ? point.applyQuaternion(right.turn).add(right.at) : point;
  }

  /** Whoever sees them from outside takes over what a hand is at, and how much it is about that. */
  shown(i: 0 | 1, out: HandAt): number {
    const from = this.stances[i];
    if (!from) return 0;
    out.at.copy(from.at);
    out.turn.copy(from.turn);
    out.curl.set(from.curl);
    out.thumb = from.thumb;
    out.spread = from.spread;
    out.elbow = from.elbow;
    out.straight = from.straight;
    return this.about[i];
  }
  /** How much there is a tool in the right hand, from 0 to 1. */
  get carries(): number {
    return this.tool ? (1 - this.stowed) * (1 - this.changing) : 0;
  }

  private mind(scene: Scene, i: 0 | 1): void {
    const { playing } = this;
    const { body, mask, rests, shade, look, mode, still, style, dt } = scene;
    const work = i || style === 'pull' ? this.labour : this.propped;
    const water = mode === 'swimming' || mode === 'diving' ? body.wet : 0;
    const most = Math.max(
      Number(this.seated[i] || !!(playing && (i ? playing.gesture.right : playing.gesture.left))),
      Number(!!mask?.job && !(i ? scene.using : look > 0)),
      ...[work, water, this.towed, this.ledge, this.caught[i], body.climb],
      rests?.[i].amount ?? 0,
      i ? Math.max(this.ready, clamp(this.raised.value, 0, 1)) : Math.max(look, shade?.amount ?? 0),
    );
    this.about[i] += (most - this.about[i]) * (still ? 1 : ease(dt, 12));
  }

  private hang(tool: Object3D | null): void {
    if (this.tool !== tool) this.tool?.removeFromParent();
    this.tool = tool;
    if (!tool) return;
    tool.visible = true;
    const { at, turn = [0, 0, 0] } = mounts[tool.name] ?? other;
    this.socket.position.fromArray(at);
    this.socket.rotation.set(...turn);
    this.socket.add(tool);
  }

  /** Follow what they do by the frame, as weights that never jump. */
  private weigh(scene: Scene): void {
    const { dt, still, body, mode, using, ready, work, drive, style } = scene;
    const go = (from: number, to: number, rate: number) =>
      from + (to - from) * (still ? 1 : ease(dt, rate));
    const { playing } = this;
    if (playing) {
      playing.time += dt * playing.pace;
      if (playing.time >= spanOf(playing.gesture) || still) this.playing = null;
    }
    this.limp = Math.max(0, this.limp - dt / SINKS);
    this.eased = Math.max(0, this.eased - dt / EASES);
    this.drums += dt;
    const swims = mode === 'swimming' || mode === 'diving';
    this.labour = go(this.labour, Number(work !== null), work === null ? 7 : 14);
    const props = work !== null && style === 'steady';
    this.propped = go(this.propped, Number(props), props ? 11 : 9);
    if (work !== null) this.work = work;
    this.ready = go(this.ready, Number(ready || using), 9);
    if (still) this.raised.set(Number(using));
    else this.raised.step(dt, Number(using), using ? 19 : 12);
    // Their mask comes first: the drive waits until both hands are done with it.
    const shown = !!drive?.swapping;
    const { snare, toil } = scene;
    // Two things that take both hands go down and come up one after the other.
    const other = !!drive && !!this.led && this.led !== drive.model && this.towed > 0.02;
    const mends = playing?.name === 'deed' && !!playing.gesture.right && !!playing.gesture.left;
    const holding =
      !!drive &&
      (swims || shown || !!drive.sight) &&
      !other &&
      !using &&
      work === null &&
      !scene.mask?.job &&
      !snare &&
      !toil &&
      !mends;
    this.opened = go(this.opened, Number(!!scene.reloading), 8);
    this.closer = go(this.closer, Number(shown && holding), 8);
    this.towed = go(this.towed, Number(holding), 7);
    if (still) this.pulled.set(drive?.load ?? 0);
    else this.pulled.step(dt, drive?.load ?? 0, 7);
    this.glide = go(this.glide, Number(swims && scene.gliding), 7);
    this.brace = go(this.brace, Number(swims && scene.bracing), 8);
    this.tuck = go(this.tuck, mode === 'crouching' ? 1 : 0, 9);
    this.air = go(this.air, Number(mode === 'airborne' && !still), mode === 'airborne' ? 7 : 12);
    this.ledge = go(this.ledge, Number(!!scene.ledge && !still), scene.ledge ? 16 : 6);
    const coasting = body.stroke < 0.6 ? ramp(body.speed, 0.4, 1.7) : 0;
    this.slowing = go(this.slowing, swims && !drive && !scene.gliding ? coasting : 0, 9);

    // The right hand puts its tool away before it is needed, and leaves it there for a while. Even
    // one that they carry about would come into their face otherwise, with a hand on the mask.
    const takes = !!playing?.gesture.right && !playing.gesture.keeps;
    const both = takes || !!toil || (!!scene.mask?.job && !using) || mode === 'piloting';
    const wanted =
      both ||
      (body.stroke > 0.3 && !ready) ||
      body.climb > 0.3 ||
      !!scene.ledge ||
      scene.gliding ||
      !!scene.rests?.[1].held;
    this.busy = wanted ? SETTLED : Math.max(0, this.busy - dt);
    const bare = !!scene.bare;
    // Whoever takes a hand off the drive, or has nothing in either, pulls with the other one empty.
    const pulls = work !== null && style === 'pull' && (bare || !!drive);
    const rides = !!scene.rests?.[1].firm && scene.rests[1].held;
    const empty =
      !using &&
      (rides ||
        (pulls && !scene.kept) ||
        (work === null &&
          (both || (!scene.kept && (bare || this.busy > 0 || scene.level * scene.look > 0.4)))));
    const pace = (scene.ledge ? 2.6 : both ? 1.9 : 1) / STOW;
    if (!snare)
      this.stowed = still
        ? Number(bare && empty)
        : clamp(
            this.stowed + (empty || holding ? pace : using ? -1.5 / STOW : -1 / STOW) * dt,
            0,
            1,
          );

    // One tool goes down out of view, and the next one comes up.
    const stays = (style === 'pull' && work !== null) || (!!snare && !snare.armed);
    const asked = stays ? this.tool : scene.tool;
    if (asked === this.tool) this.changing = Math.max(0, this.changing - dt / SWAP);
    else {
      this.changing += dt / (SWAP * 0.7);
      if (this.changing >= 1 || still || !this.tool || this.stowed > 0.5) {
        this.hang(asked);
        this.changing = still ? 0 : Math.min(1, this.changing);
      }
    }
    if (snare?.armed) {
      // They have what they hit it with, whatever they had in their hand before.
      if (this.tool !== scene.tool) this.hang(scene.tool);
      this.changing = this.stowed = 0;
    }
    this.tight = go(
      this.tight,
      Number(
        !!playing ||
          !!scene.mask?.job ||
          !!snare ||
          !!toil ||
          !!scene.uses ||
          (work !== null && style !== 'steady'),
      ),
      20,
    );
  }

  /** Where a hand is while nothing in particular is asked of it. */
  private stand(scene: Scene, i: 0 | 1, out: Pose): void {
    const { step } = this;
    const { body, now, still } = scene;
    // The arm goes forward with the other leg, and the right one is half a turn behind.
    const gait = body.gait + i * 0.5;
    out.set(idle);
    lay(out, tucked, this.tuck);
    if (body.pace > 0.002) {
      readCycle(walking, gait, step);
      lay(out, step, body.pace * (1 - 0.55 * this.tuck) * (1 - 0.35 * body.sodden));
      if (body.run > 0.002) {
        readCycle(running, gait, step);
        lay(out, step, body.pace * smooth(body.run));
      }
    }
    if (this.air > 0.002) {
      step.set(flying);
      // They go up when the ground falls away, and down on the way up.
      nudge(step, 0, clamp(-body.rise * 0.011, -0.06, 0.1), 0);
      lay(out, step, this.air * (i ? 0.8 : 1));
    }
    if (still) return;
    // Wet sleeves hang straight down, and whatever is in the pack pulls at the shoulders.
    const { sodden } = body;
    if (sodden > 0.01) nudge(out, 0.012 * sodden, -0.035 * sodden, 0.012 * sodden);
    // The arm on the side that land goes down on is the one that goes out.
    const tips = Math.max(0, body.sea.aside * SIDES[i]);
    if (tips > 0.002) lay(out, flying, BALANCE * Math.min(1, tips));
    const calm = 1 - 0.8 * body.pace;
    const slow = now * 0.62 + i * 9;
    nudge(
      out,
      0.006 * calm * drift(slow, 1 + i),
      0.007 * calm * drift(slow, 5 + i) + this.breath(body),
      0.006 * calm * drift(slow, 9 + i),
    );
    roll(out, 0.035 * calm * drift(slow * 0.8, 3 + i), 0.03 * calm * drift(slow * 0.9, 7 + i), 0);
    for (let f = 0; f < 4; f++)
      out[CURL + f] = (out[CURL + f] ?? 0) + 0.05 * calm * drift(now * 0.5 + f * 0.6, 11 + i);
  }

  private breath(body: BodyMotion): number {
    return (body.fill - 0.5) * (0.008 + 0.014 * body.effort);
  }

  /** The way of the water, for a hand with nothing in it. */
  private swim(scene: Scene, i: 0 | 1, out: Pose): void {
    const { step, tilt } = this;
    const { body, now, still, pitch } = scene;
    if (body.wet < 0.002) return;
    const side = SIDES[i];
    const slow = still ? 0.2 : now / 2.7 + (i ? 0.13 : 0);
    readTread(slow, step);
    if (!still) nudge(step, 0, this.breath(body) + 0.008 * drift(now * 0.8, i + 2), 0);
    if (this.slowing > 0.002) lay(step, brake, 0.85 * smooth(this.slowing));
    if (body.stroke > 0.002) {
      const { way } = body;
      readStroke(body.turn, [way[0] * -side, way[1], way[2]], this.edges[i]);
      // Straight ahead is where they swim, and not always where they look.
      const lift = clamp(-pitch * 0.42, -0.42, 0.5) * Math.min(1, Math.hypot(way[0], way[2]) * 1.4);
      carry(this.edges[i], tilt.setFromAxisAngle(X, lift), CHEST);
      if (body.crawl > 0.002) {
        // The water is level, wherever they look. Half a turn lies between one arm and the other.
        readCrawl(body.turn + i * 0.5, this.reaching);
        const level = clamp(-pitch * 0.8, -0.5, 0.75);
        carry(this.reaching, tilt.setFromAxisAngle(X, level), CHEST);
        lay(this.edges[i], this.reaching, smooth(body.crawl / Math.max(0.01, body.stroke)));
      }
      // They bank into a turn, and the inner arm goes low.
      nudge(this.edges[i], 0, clamp(body.spin * 0.012, -0.035, 0.035) * side, 0);
      lay(step, this.edges[i], smooth(body.stroke));
    }
    if (this.glide > 0.002) lay(step, arrow, smooth(this.glide));
    if (this.brace > 0.002) {
      const up = this.edges[i];
      up.set(brake);
      nudge(up, 0.05, 0.2, 0);
      lay(step, up, 0.8 * this.brace);
    }
    lay(out, step, smooth(body.wet));
  }

  /** Hand over hand. Each hand stays on its hold until the body has gone past it. */
  private climb(scene: Scene, i: 0 | 1, out: Pose): void {
    const { body, wall, pitch } = scene;
    if (body.climb < 0.002) return;
    const { step, tilt } = this;
    const at = (((body.grip + i * 0.5) % 1) + 1) % 1;
    const on = 0.74;
    const [top, low] = [0.27, 0.27 - on * LAP];
    // The rest of the time it is on its way up to the next one.
    const free = Math.max(0, (at - on) / (1 - on));
    const y = free > 0 ? mix(low, top, smooth(free)) : top - at * LAP;
    const off = Math.sin(free * Math.PI);
    const reach = clamp((y + 0.09) / 0.4, -1, 1);
    step.set(
      pose(
        [-0.17 - 0.02 * off, y, -clamp(wall, 0.4, 0.5) + 0.05 + 0.1 * off],
        [0.08, 1, -0.32 + 0.22 * reach],
        [0.12, -0.1, -1],
        curls.grasp,
        { thumb: 0.5 - 0.4 * off, elbow: 0.55 - 0.2 * reach },
      ),
    );
    for (let f = 0; f < 4; f++) step[CURL + f] = (step[CURL + f] ?? 0) * (1 - 0.75 * off);
    carry(step, tilt.setFromAxisAngle(X, -pitch), this.lean.set(0, 0, 0));
    lay(out, step, smooth(body.climb));
  }

  /** On the edge of the rock, which stays where it is while they come up past it. */
  private mantle(scene: Scene, i: 0 | 1, out: Pose): void {
    const { ledge, pitch } = scene;
    const edge = this.edges[i];
    if (ledge) {
      const [x, high, far] = ledge[i].toArray();
      const above = clamp(-high / 0.5, 0, 1);
      // Once they are over it they push down, close to the body.
      const y = Math.max(high, -0.27);
      const z = Math.min(far, -0.42);
      edge.set(
        pose(
          [x * -SIDES[i], y + 0.02, z],
          [0.25 * above, 0.35 * (1 - above), -1],
          [0.05, -1, -0.15 * (1 - above)],
          above > 0.4 ? curls.flat : curls.loose,
          { thumb: 0.1, elbow: 0.35 + 0.5 * above },
        ),
      );
      carry(edge, this.tilt.setFromAxisAngle(X, -pitch), this.lean.set(0, 0, 0));
    }
    if (this.ledge > 0.002) lay(out, edge, smooth(this.ledge));
  }

  /** An empty hand closes when they are afraid, or cold. */
  private clench({ clench = 0, still, body }: Scene, i: 0 | 1, out: Pose): void {
    const hard = still || this.stowed < i ? 0 : 0.42 * clench * (1 - 0.7 * smooth(body.stroke));
    if (hard < 0.004) return;
    for (let f = 0; f < 4; f++) out[CURL + f] = mix(out[CURL + f] ?? 0, 1, hard);
    out[THUMB] = mix(out[THUMB] ?? 0, 0.8, hard);
  }

  /** Fast and small, and never twice the same. Whatever a hand has hold of steadies it. */
  private shiver({ tremble = 0, still, now, level }: Scene, i: 0 | 1, out: Pose): void {
    const much = still ? 0 : tremble * (i ? 0.7 : 1 - level);
    if (much < 0.004) return;
    // It comes and goes, as shivers do.
    const wave = much * (0.55 + 0.45 * drift(now * 1.9, 61 + i));
    nudge(
      out,
      0.0016 * wave * Math.sin(now * 57 + i),
      0.0026 * wave * Math.sin(now * 63 + 2 * i),
      0,
    );
    roll(out, 0.013 * wave * Math.sin(now * 60 + 1 + i), 0, 0.017 * wave * Math.sin(now * 54 + i));
    for (let f = 0; f < 4; f++)
      out[CURL + f] = (out[CURL + f] ?? 0) + 0.035 * wave * Math.sin(now * 61 + f * 1.3 + i);
  }

  /** What the right hand does with a tool in it. */
  private wield(scene: Scene, out: Pose): void {
    const { step } = this;
    const { body, still, now, style } = scene;
    const up = this.raised.value;
    const low = 1 - clamp(up, 0, 1);
    out.set(armed.rest);
    lay(out, armed.tucked, this.tuck);
    lay(out, armed.running, body.pace * smooth(body.run) * low);
    lay(out, armed.ready, this.ready);
    lay(out, armed.up, up);
    if (scene.kept) lay(out, armed.ready, 0.6 * low);
    lay(out, armed.open, smooth(this.opened));
    if (!still) {
      const swing = body.gait * Math.PI * 2;
      const amount = body.pace * low * (0.7 + 0.9 * body.run);
      nudge(
        out,
        -0.012 * amount * Math.cos(swing),
        0.012 * amount * Math.cos(swing * 2 + 0.7) + this.breath(body) * (0.3 + 0.7 * low),
        0.022 * amount * Math.cos(swing),
      );
      roll(out, 0.035 * amount * Math.cos(swing * 2 + 1.2), 0.03 * amount * Math.cos(swing), 0);
      // In the water it hangs on a loose arm, and in the air it is held clear.
      const loose = low * (0.35 + 0.65 * body.wet) * (1 - 0.8 * body.pace);
      nudge(
        out,
        0.008 * loose * drift(now * 0.7, 21),
        0.012 * loose * drift(now * 0.6, 23) + 0.05 * this.air * low,
        0.01 * loose * drift(now * 0.55, 25),
      );
      roll(out, 0.05 * loose * drift(now * 0.5, 27), 0.04 * loose * drift(now * 0.45, 29), 0);
      nudge(out, 0.0008 * up * drift(now * 2.3, 31), 0.0008 * up * drift(now * 2.6, 33), 0);
    }
    if (this.labour > 0.002 && style !== 'pull') {
      if (style === 'swing') readCycle(swinging, still ? 0.45 : this.work, step);
      else {
        this.press(1, step);
        // It hums in the hand.
        if (!still) nudge(step, 0.0012 * Math.sin(now * 83), 0.0012 * Math.sin(now * 71), 0);
      }
      lay(out, step, smooth(this.labour));
    }
    const { hold } = mounts[this.tool?.name ?? ''] ?? other;
    if (hold) {
      for (const [f, curl] of hold.curl.entries()) out[CURL + f] = curl;
      out[THUMB] = hold.thumb;
    }
    const down = smooth(this.changing);
    if (down > 0.002) {
      step.set(out);
      nudge(step, -0.05, -0.3, 0.1);
      roll(step, -0.7, 0, 0);
      lay(out, step, down);
    }
  }

  /** The right hand while the bracelet is read. It is beside the picture, and never in front of it. */
  private idle({ body, look, level, real, now, still, rests }: Scene, out: Pose): void {
    const calm = (1 - body.pace) * (1 - smooth(body.stroke)) * (1 - (rests?.[1].amount ?? 0));
    const amount = still ? 0 : smooth(look * level) * this.stowed * calm;
    lay(out, beside, amount);
    this.limbers[1].step(real, now, amount, out);
  }

  /**
   * An arm that holds a picture up goes with the steps and the water. The picture is fixed to it, so
   * this is all that moves that, and it is small enough to read and to aim at. It shifts more than it
   * turns, because a turn throws the far end of the picture about. A runner's steps come faster, and
   * so each of them does less.
   */
  private carryPicture({ body, now, still, level, share = 1 }: Scene, out: Pose): void {
    if (still || level < 0.002) return;
    const swing = body.gait * Math.PI * 2;
    const step = share * level * body.pace * (1 - 0.35 * body.run);
    const loose = share * level * body.wet * (0.4 + 0.6 * body.stroke);
    nudge(
      out,
      0.005 * step * Math.sin(swing) + 0.007 * loose * drift(now * 0.9, 51),
      0.003 * step * Math.cos(swing * 2 + 0.7) + 0.008 * loose * drift(now * 0.8, 53),
      0.002 * step * Math.cos(swing) + 0.006 * loose * drift(now * 0.7, 55),
    );
    roll(
      out,
      0.004 * step * Math.cos(swing * 2 + 1.2) + 0.012 * loose * drift(now * 0.75, 57),
      0.006 * step * Math.sin(swing) + 0.012 * loose * drift(now * 0.65, 59),
      0,
    );
  }

  /**
   * Hold a tool to the work with both hands. They turn to it as one, about the chest, so that the
   * tool never leaves the hand under it and no arm gets in the way of the other.
   */
  private press(i: 0 | 1, out: Pose): void {
    const { spot, tilt, lean, work } = this;
    out.set(armed.steady);
    if (!i) this.prop(out);
    // It drags a little on the way through.
    const drag = work - 0.28;
    nudge(out, 0, 0.03 * drag, 0.12 * drag + 0.5 * (spot.z - AHEAD.z));
    const far = Math.max(0.2, -spot.z);
    const yaw = -Math.atan2(spot.x, far) * AIM * -SIDES[i];
    tilt.setFromEuler(this.angles.set(Math.atan2(spot.y, far) * AIM, yaw, 0));
    carry(out, tilt, lean.copy(CHEST));
  }

  /** From how the right hand holds a tool to how the left one holds it from below. */
  private prop(out: Pose): void {
    const { at, turn = [0, 0, 0], under = UNDER } = mounts[this.tool?.name ?? ''] ?? other;
    const { tilt, lean, angles } = this;
    // The right one is written as a left one, so this is where it is taken out of the mirror.
    const [x = 0, y = 0, z = 0, qx = 0, qy = 0, qz = 0, qw = 1] = out;
    const palm = this.palm.set(qx, -qy, -qz, qw);
    lean.fromArray(under).applyEuler(angles.set(...turn, 'XYZ'));
    lean.x += at[0];
    lean.y += at[1];
    lean.z += at[2];
    lean.applyQuaternion(palm);
    out.set(support);
    out[0] = lean.x - x;
    out[1] = lean.y + y;
    out[2] = lean.z + z;
    tilt.setFromEuler(angles).premultiply(palm);
    tilt.multiply(this.wrist.fromArray(support, TURN)).toArray(out, TURN);
    angles.order = 'YXZ';
  }

  /** The left hand helps with the work, or does it alone. */
  private help(scene: Scene, out: Pose): void {
    const { propped } = this;
    if (propped > 0.002) {
      this.press(0, this.step);
      // It comes up from below and goes away there, and never through the tool.
      const clear = Math.sin(propped * Math.PI);
      nudge(this.step, -0.05 * clear, -0.12 * clear, 0);
      lay(out, this.step, smooth(propped));
    }
    if (this.labour < 0.002 || scene.style === 'steady') return;
    if (scene.style === 'pull') readCycle(pulling, scene.still ? 0.4 : this.work, this.step);
    else {
      this.step.set(tucked);
      nudge(this.step, 0, -0.03, 0.02);
    }
    lay(out, this.step, smooth(this.labour));
  }

  /** On the two grips of a drive, wherever that is and however it leans. */
  private hold(i: 0 | 1, out: Pose): void {
    if (this.towed < 0.002) return;
    const { step, berth, sight } = this;
    step.set(out);
    const grip = (sight?.grips ?? GRIPS)[i];
    gripped(this.rail.multiplyMatrices(berth, grip), SIDES[i], step, sight?.thick ?? 0.017);
    if (sight && i) {
      // One finger lies along the shutter, and the thumb goes round with the lever.
      step[CURL] = (step[CURL] ?? 0) - 0.3 * (1 - sight.press);
      step[THUMB] = (step[THUMB] ?? 0) - 0.75 * Math.sin(Math.PI * sight.wind);
    }
    lay(out, step, ramp(this.towed, 0, IN_HAND));
  }

  /**
   * How far below its place the drive is. Hands reach down out of view for it, and it comes up
   * and goes away in them, so that it is never seen on its own.
   */
  private sunk(): number {
    return SUNK * (1 - ramp(this.towed, IN_HAND, 1));
  }

  /** Where the drive itself is, held out in front. Their hands go where its grips are. */
  private lead({ drive, now, still }: Scene): void {
    if (drive && (!this.led || this.led === drive.model || this.towed <= 0.02)) {
      this.led = drive.model;
      this.sight = drive.sight ?? null;
    }
    const { led } = this;
    if (!led) return;
    const pull = this.pulled.value;
    led.visible = this.towed > IN_HAND;
    if (this.sight) this.aim(led, this.sight, now, still);
    if (!drive && this.towed < 0.01) this.led = this.sight = null;
    if (this.sight || !this.led) return;
    const sway = still ? 0 : uneven(now * 1.3) * 0.006 * (1 - pull);
    const shake = still ? 0 : Math.sin(now * 71) * 0.0012 * pull;
    const { closer } = this;
    led.position.set(
      0,
      -0.258 + 0.008 * (pull + closer) + sway + shake - this.sunk(),
      -0.6 - 0.03 * pull + 0.16 * closer,
    );
    led.rotation.set(0.12 - 0.08 * pull + 0.42 * closer, 0, sway * 2.4);
    this.berth.compose(led.position, led.quaternion, ONE);
  }

  /** Hold something up so that its finder is right before the eyes, or let it hang. */
  private aim(led: Object3D, { lift, finder, far, press }: Sight, now: number, still: boolean) {
    const up = smooth(lift);
    const loose = still ? 0 : 1 - 0.8 * up;
    const [x, y, z] = finder;
    led.position.set(
      mix(HANGS[0], -x, up) + 0.004 * loose * drift(now * 0.7, 61),
      // On its way it swings out a little, so that it does not come up through their chin.
      mix(HANGS[1], -y, up) + 0.006 * loose * uneven(now * 1.3) - this.sunk(),
      mix(HANGS[2], -far - z, up) - 0.05 * Math.sin(Math.PI * up),
    );
    led.rotation.set(
      TIPPED * (1 - up) - (still ? 0 : 0.012 * press * up),
      0,
      0.03 * loose * drift(now * 0.5, 63),
    );
    this.berth.compose(led.position, led.quaternion, ONE);
  }

  /** Whether that hand is on its grip, or on the way there. */
  private steers({ controls, using, work, look }: Scene, i: 0 | 1): boolean {
    if (!controls) return false;
    const { playing, stowed } = this;
    return i
      ? !using && work === null && stowed >= 1 && !playing?.gesture.right
      : look <= 0 && !playing?.gesture.left;
  }

  /** Fix the arms to the bench, or to the eyes again, without moving either hand. */
  private settle(scene: Scene): void {
    const { controls } = scene;
    for (const i of [0, 1] as const) {
      const on = this.steers(scene, i);
      if (on === this.seated[i]) continue;
      this.seated[i] = on;
      if (!on) this.followers[i].move(this.back, this.home, SIDES[i]);
      else if (controls) this.followers[i].move(controls.there, controls.turn, SIDES[i]);
    }
    this.steering = !!controls;
    if (!controls) return;
    this.back.copy(controls.there).invert();
    this.home.copy(controls.turn).invert();
  }

  /** On a grip, seen from the bench. What is too far off is only reached for. */
  private steer({ controls, still, now }: Scene, i: 0 | 1, out: Pose): void {
    if (!controls) return;
    out.set(controls.grips[i]);
    const { lean } = this;
    lean.fromArray(out).sub(SHOULDER);
    const far = lean.length();
    const short = clamp((far - FURTHEST) / 0.25, 0, 1);
    if (short > 0) {
      lean.multiplyScalar(FURTHEST / far).add(SHOULDER);
      lean.toArray(out);
      for (let f = CURL; f <= THUMB; f++) out[f] = (out[f] ?? 0) * (1 - 0.75 * short);
    }
    out[CURL] = (out[CURL] ?? 0) - 0.22 * (1 - (controls.triggers[i] ?? 1));
    if (still) return;
    // Hands that have held on for a while ease their hold now and then, and never press into it.
    for (let f = 0; f < 4; f++)
      out[CURL + f] = (out[CURL + f] ?? 0) + 0.012 * (drift(now * 0.55 + f * 0.5, 41 + i) - 1);
    out[THUMB] = (out[THUMB] ?? 0) + 0.03 * (drift(now * 0.4, 43 + i) - 1);
    if (i || this.drums > ROLLS * DRUM[1]) return;
    // The little finger comes first. The last roll is the softest.
    const roll = Math.floor(this.drums / DRUM[1]);
    for (let f = 0; f < 4; f++) {
      const time = this.drums - roll * DRUM[1] - (3 - f) * DRUM[0];
      const up = Math.sin(Math.PI * clamp((time + 0.05) / 0.17, 0, 1));
      out[CURL + f] = (out[CURL + f] ?? 0) - (0.34 - 0.07 * roll) * up;
    }
  }

  update(scene: Scene): void {
    const { dt, real, still, spread, body, controls } = scene;
    this.weigh(scene);
    this.settle(scene);
    this.lead(scene);
    const { playing, goals, step } = this;

    this.spot.lerp(scene.thing ?? AHEAD, still ? 1 : ease(dt, 30));
    body.reach = 0;
    const deed =
      playing?.name === 'deed' || playing?.name === 'habit' ? ramp(playing.time, 0, 0.3) : 0;
    const joined = Math.max(this.opened, this.propped, deed);
    for (const i of [0, 1] as const) {
      const goal = goals[i];
      if (this.seated[i]) {
        this.steer(scene, i, goal);
        this.caught[i] = this.use(scene, i, goal);
        if (!i) body.reach = 0;
        continue;
      }
      const out = i ? this.free : goal;
      if (controls) {
        out.set(controls.grips[i]);
        shift(out, this.back, this.home, SIDES[i]);
      } else if (scene.mode === 'piloting') out.set(seated);
      else {
        this.stand(scene, i, out);
        this.swim(scene, i, out);
        this.climb(scene, i, out);
        this.mantle(scene, i, out);
        this.clench(scene, i, out);
        const rest = scene.rests?.[i];
        if (rest) lay(out, rest.pose, rest.amount);
        if (!i && scene.shade) lay(out, scene.shade.pose, scene.shade.amount);
        if (i) this.idle(scene, out);
      }
      if (i) {
        // Empty, or with a tool in it, or on the way from the one to the other.
        this.wield(scene, this.held);
        if (this.stowed <= 0) goal.set(this.held);
        else if (this.stowed >= 1) goal.set(this.free);
        else readTrack(this.draw, this.stowed, this.free, goal);
      } else this.help(scene, goal);
      this.hold(i, goal);
      const track = playing && (i ? playing.gesture.right : playing.gesture.left);
      if (track) {
        readTrack(track, playing.time, goal, step);
        goal.set(step);
      }
      if (!i) body.reach = goal[REACH] ?? 0;
      reachTo(goal, this.spot, SIDES[i]);
      const held = this.unmask(scene, i, goal);
      if (!i && scene.look > 0) {
        step.set(reading);
        lay(step, projecting, scene.level);
        if (!still) this.limbers[0].step(real, scene.now, scene.level * scene.look, step);
        this.carryPicture(scene, step);
        lay(goal, step, scene.look);
      }
      const seized = scene.snare ?? scene.toil;
      this.caught[i] = seized?.read(i, goal, step) ?? 0;
      if (seized) goal.set(step);
      else this.caught[i] = this.use(scene, i, goal);
      this.shiver(scene, i, goal);
      // Two hands on one tool stay as far apart as they are, however narrow the window is. So do
      // those on the drive, and one that lies on something.
      const laid = Math.max(scene.rests?.[i].amount ?? 0, i ? 0 : (scene.shade?.amount ?? 0));
      goal[0] =
        (goal[0] ?? 0) * mix(spread, 1, Math.max(held, joined, laid, this.towed, this.caught[i]));
    }
    // Water holds an arm back, and lets the hand trail after it.
    const wet = Math.max(body.wet, 0.7 * body.sodden) * (1 - 0.6 * this.raised.value);
    const rate = mix(mix(27, 17, wet), 46, this.tight);
    const wrist = mix(mix(22, 11.5, wet), 38, this.tight);
    const fingers = mix(mix(20, 10, wet), 34, this.tight);
    for (const i of [0, 1] as const) {
      this.mind(scene, i);
      const one = this.followers[i];
      const sure = !i && scene.look > 0.02 ? 1 : 0;
      const lifted = playing && (i ? playing.gesture.right : playing.gesture.left);
      const reads = !i && scene.look > 0;
      const free = !lifted && !reads && !scene.snare && !scene.toil && scene.uses?.side !== i;
      const rest = scene.rests?.[i];
      const clings = !!rest?.firm && rest.held && rest.amount > 0.5;
      const holds = this.seated[i] || ((this.towed > IN_HAND || clings) && free);
      this.clasps[i] = holds ? this.clasps[i] + dt : 0;
      const pass = still || (i === 1 && this.tight > 0.5) ? 1 : 0;
      // A hand that has hold of the mask goes with it, and does not trail behind it.
      // Nor do hands on the drive, which would be left in front of them on its own.
      // One that lies on a wall stays there while they look about.
      const laid = rest?.amount ?? 0;
      const eased = i && (scene.using || scene.work !== null) ? 0 : this.eased;
      const slack = 1 - 0.68 * smooth(Math.max(eased, i ? 0 : this.limp));
      const fast =
        900 * Math.max(this.grips[i], this.caught[i]) ** 2 +
        30 * ramp(this.towed, 0, IN_HAND) +
        2500 * ramp(this.clasps[i], ...CLASPS) ** 3 +
        140 * ramp(laid, 0.5, 1);
      one.step(
        sure ? real : dt,
        goals[i],
        still ? 1e4 : mix(rate * slack, 30, sure) + 10 * pass + fast,
        still ? 1e4 : mix(wrist * slack, 30, sure) + fast,
        still ? 1e4 : fingers * slack,
      );
    }
    this.show(scene);
  }

  /** On something that they use, wherever that is. Returns how much the hand is about it. */
  private use({ uses }: Scene, i: 0 | 1, goal: Pose): number {
    if (uses?.side !== i) return 0;
    const much = uses.read(goal, this.step);
    goal.set(this.step);
    return much;
  }

  /** At work on their mask, wherever that is. Returns how firmly the hand has hold of it. */
  private unmask({ mask, using, look }: Scene, i: 0 | 1, goal: Pose): number {
    const { grips, edges } = this;
    grips[i] = 0;
    if (!mask?.job || (i ? using : look > 0)) return 0;
    const { job, time, there, turn, back, home } = mask;
    const track = i ? job.right : job.left;
    // It goes there without a tool in it, also when there is no time to lose.
    const empty = i ? ramp(this.stowed, 0.5, 1) : 1;
    if (empty <= 0 || time <= 0 || time >= lengthOf(track)) return 0;
    const [from, to] = job.holds[i];
    grips[i] = empty * ramp(time, from - 0.12, from) * (1 - ramp(time, to, to + 0.12));
    const near = edges[i];
    near.set(goal);
    shift(near, back, home, SIDES[i]);
    readTrack(track, time, near, goal);
    shift(goal, there, turn, SIDES[i]);
    return ramp(time, 0, 0.25) * (1 - ramp(time, lengthOf(track) - 0.3, lengthOf(track)));
  }

  private set(i: 0 | 1): void {
    const stance = this.stances[i];
    if (!stance) return;
    const { now } = this.followers[i];
    unpack(now, SIDES[i], stance);
    if (this.seated[i]) {
      // They lean after a grip that is further off than an arm likes to be.
      this.lean.fromArray(now).sub(SHOULDER);
      const far = this.lean.length();
      this.lean.multiplyScalar(Math.max(0, far - EASY) / far);
      this.lean.x *= -SIDES[i];
      this.arms[i].pose(stance, this.lean);
      return;
    }
    this.arms[i].pose(stance, this.lean);
  }

  /** Pulled by the hand, the arm goes straight, and then the shoulder comes after it. */
  private stretch(i: 0 | 1, uses: boolean): void {
    const much = this.caught[i];
    if (much < 0.002) return;
    const { arm: way, lean } = this;
    way.fromArray(this.followers[i].now).sub(SHOULDER);
    way.x *= -SIDES[i];
    way.sub(lean);
    const far = way.length();
    if (uses) {
      // After something that they use it only comes forward, and so it stays out of view.
      const aside = Math.hypot(way.x, way.y);
      const ahead = Math.sqrt(Math.max(0, STRETCHED ** 2 - aside ** 2));
      const more = much * Math.max(0, -way.z - ahead);
      lean.z -= more;
      lean.y -= 0.3 * more;
      return;
    }
    lean.addScaledVector(way, (much * Math.max(0, far - STRETCHED)) / far);
  }

  private show({ body, uses }: Scene): void {
    for (const i of [0, 1] as const) {
      // The shoulders come forward for a swimmer.
      this.lean.copy(SWIMMING).multiplyScalar(body.wet);
      this.lean.y += this.breath(body);
      this.stretch(i, uses?.side === i);
      this.set(i);
    }
    this.socket.visible = this.stowed < 0.5;
  }

  dispose(): void {
    this.tool?.removeFromParent();
    this.tool = null;
    for (const arm of this.arms) arm.dispose();
  }
}
