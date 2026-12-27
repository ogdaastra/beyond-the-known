import type { Vec3 } from '../contracts';
import type { Field } from './field';
import type { Point } from './point';
import type { Side } from './shape';

/** Metres from which a wall still gives something back. */
export const REACH = 42;
/** How loud a wall right beside them is, against what it answers. */
const LEVEL = 0.3;
/** Metres a second. Under water it is really faster, and then nobody could tell where a wall is. */
export const SPEED = { air: 343, water: 620 } as const;
/** A wall that is suddenly this much nearer or further is another wall. */
const OTHER = 3;

/** How much a wall gives back from so far off. */
export const gives = (far: number): number => (far < REACH ? LEVEL * (1 - far / REACH) ** 1.5 : 0);

export const ways: readonly Vec3[] = [
  [1, 0, 0],
  [0, 0, 1],
  [-1, 0, 0],
  [0, 0, -1],
  [0.6, 0.8, 0],
  [-0.6, 0.8, 0],
];

interface Wall {
  readonly delay: DelayNode;
  readonly dull: BiquadFilterNode;
  readonly gain: GainNode;
  readonly point: Point;
  far: number;
  /** Which of several walls in turn this is, in a place that is known by its shape. */
  turn: number;
  /** What all of them are turned up or down by. */
  even: number;
}

/**
 * The first answer of the rock, from where the rock is: each side sends a sound back from its own
 * direction, later the further off it stands. So a narrow place is narrow to the ear, a cliff is on
 * one side, and a roof is overhead.
 */
export class Walls {
  readonly input: GainNode;
  private readonly walls: readonly Wall[];
  private next = 0;

  constructor(
    private readonly context: BaseAudioContext,
    field: Field,
    /** Seconds that everything is late already, for a sound that has come in through a microphone. */
    private readonly late = 0,
  ) {
    this.input = context.createGain();
    this.walls = ways.map((way) => {
      const delay = context.createDelay(0.5);
      const dull = context.createBiquadFilter();
      dull.type = 'lowpass';
      dull.Q.value = 0.3;
      const gain = context.createGain();
      gain.gain.value = 0;
      const point = field.point();
      point.toward(way);
      this.input.connect(delay).connect(dull).connect(gain).connect(point.input);
      return { delay, dull, gain, point, far: Infinity, turn: -1, even: 1 };
    });
  }

  /** Looks at one side at a time. `reach` says how far off the rock is that way, or null for none. */
  look(reach: (way: Vec3, most: number) => number | null, wet: boolean): void {
    const i = this.next;
    this.next = (i + 1) % this.walls.length;
    const [wall, way] = [this.walls[i], ways[i]];
    if (!wall || !way) return;
    if (wall.turn >= 0) {
      // It was somewhere else until now.
      wall.point.toward(way);
      wall.turn = -1;
      wall.far = Infinity;
    }
    const far = reach(way, REACH) ?? Infinity;
    this.set(wall, far, Math.abs(far - wall.far) > OTHER, 1, wet);
  }

  /** The walls of a closed place, from where each of them really faces the ear. */
  face(sides: readonly Side[], even: number, wet: boolean): void {
    for (const [i, { way, far, turn }] of sides.entries()) {
      const wall = this.walls[i];
      if (!wall) continue;
      const other = turn !== wall.turn;
      if (!other && far === wall.far && Math.abs(even - wall.even) < 0.02) continue;
      wall.turn = turn;
      wall.even = even;
      if (far < Infinity) wall.point.toward(way);
      this.set(wall, far, other, even, wet);
    }
  }

  private set(wall: Wall, far: number, another: boolean, even: number, wet: boolean): void {
    const now = this.context.currentTime;
    const { delay, dull, gain } = wall;
    const before = wall.far;
    wall.far = far;
    const other = another || far === Infinity || before === Infinity;
    if (other) gain.gain.setTargetAtTime(0, now, 0.05);
    if (far === Infinity) return;
    const seconds = Math.max(
      0,
      Math.min(0.5, (2 * far) / (wet ? SPEED.water : SPEED.air)) - this.late,
    );
    // Sliding it a long way would be heard as a change of pitch. By then the old one is gone.
    if (other) delay.delayTime.setValueAtTime(seconds, now + 0.25);
    else delay.delayTime.setTargetAtTime(seconds, now, 0.3);
    dull.frequency.setTargetAtTime((wet ? 1600 : 5200) / (1 + far / 18), now, 0.2);
    gain.gain.setTargetAtTime(gives(far) * even, now + (other ? 0.26 : 0), 0.2);
  }

  /** In a room or a hull, whose own answer is all there is. */
  forget(): void {
    const now = this.context.currentTime;
    for (const wall of this.walls) {
      wall.far = Infinity;
      wall.gain.gain.setTargetAtTime(0, now, 0.05);
    }
  }
}

/** Seconds between the answer in front and the same answer from behind. */
const BEHIND = [0.031, 0.043] as const;

/** Lets the long answer of a room come from all of the room. Takes two channels. */
export function allRound(context: BaseAudioContext, field: Field): AudioNode {
  const split = context.createChannelSplitter(2);
  const [front, back] = [field.aim(), field.aim()];
  front.point([0, 0.35, -1], 0.6);
  back.point([0, 0.35, 1], 0.6);
  const [ahead, behind] = [context.createChannelMerger(2), context.createChannelMerger(2)];
  for (const [i, seconds] of BEHIND.entries()) {
    split.connect(ahead, i, i);
    const late = context.createDelay(0.1);
    late.delayTime.value = seconds;
    split.connect(late, i);
    late.connect(behind, 0, 1 - i);
  }
  ahead.connect(front.input);
  behind.connect(back.input);
  return split;
}
