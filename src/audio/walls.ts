import type { Vec3 } from '../contracts';
import { toward, type Field } from './field';

/** Metres from which a wall still gives something back. */
const REACH = 42;
/** How loud a wall right beside them is, against what it answers. */
const LEVEL = 0.3;
/** Metres a second. Under water it is really faster, and then nobody could tell where a wall is. */
const SPEED = { air: 343, water: 620 } as const;
/** A wall that is suddenly this much nearer or further is another wall. */
const OTHER = 3;

const ways: readonly Vec3[] = [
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
  far: number;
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
      toward(point, way);
      this.input.connect(delay).connect(dull).connect(gain).connect(point);
      return { delay, dull, gain, far: Infinity };
    });
  }

  /** Looks at one side at a time. `reach` says how far off the rock is that way, or null for none. */
  look(reach: (way: Vec3, most: number) => number | null, wet: boolean): void {
    const i = this.next;
    this.next = (i + 1) % this.walls.length;
    const [wall, way] = [this.walls[i], ways[i]];
    if (!wall || !way) return;
    const far = reach(way, REACH) ?? Infinity;
    const now = this.context.currentTime;
    const { delay, dull, gain } = wall;
    const before = wall.far;
    wall.far = far;
    const other = Math.abs(far - before) > OTHER || far === Infinity || before === Infinity;
    if (other) gain.gain.setTargetAtTime(0, now, 0.05);
    if (far === Infinity) return;
    const seconds = Math.min(0.5, (2 * far) / (wet ? SPEED.water : SPEED.air));
    // Sliding it a long way would be heard as a change of pitch. By then the old one is gone.
    if (other) delay.delayTime.setValueAtTime(seconds, now + 0.25);
    else delay.delayTime.setTargetAtTime(seconds, now, 0.3);
    dull.frequency.setTargetAtTime((wet ? 1600 : 5200) / (1 + far / 18), now, 0.2);
    gain.gain.setTargetAtTime(LEVEL * (1 - far / REACH) ** 1.5, now + (other ? 0.26 : 0), 0.2);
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
  front.point([0, 0.35, -1], 0.6, 0.001);
  back.point([0, 0.35, 1], 0.6, 0.001);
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
